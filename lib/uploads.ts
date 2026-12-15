import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { directorLimits } from "./policy";
import { db, fail, limitRequest } from "./server";
import { validAudioHeader, validImageHeader, validVideoHeader } from "./upload-format";
import { videoBucket, videoMaxBytes } from "./cinematics";

type Bucket = "director-assets" | "director-music" | typeof videoBucket;
type Ticket = { id: string; owner: string; bucket: Bucket; name: string; max_bytes: number; expires_at: string };
const temporary = (ticket: Pick<Ticket, "id" | "owner" | "name">) => `${ticket.owner}/pending/${ticket.id}/${ticket.name}`;

export async function reserveUpload(owner: string, bucket: Bucket, name: string, bytes: number) {
  await limitRequest("upload", owner, 24, 600);
  const client = db();
  const { data: expired } = await client.from("director_uploads").select("*").eq("owner", owner)
    .lt("expires_at", new Date().toISOString()).limit(12).returns<Ticket[]>();
  for (const ticket of expired ?? []) {
    const { error } = await client.storage.from(ticket.bucket).remove([temporary(ticket)]);
    if (!error) await client.from("director_uploads").delete().eq("id", ticket.id);
  }
  const id = randomUUID();
  const limits = directorLimits();
  const max = bucket === "director-assets" ? limits.imageBytes : bucket === videoBucket ? videoMaxBytes : limits.musicBytes;
  if (bytes > max) return fail(413, "O arquivo excede o tamanho permitido nesta instalação.");
  const reserved = await client.rpc("director_reserve_upload", {
    p_id: id, p_owner: owner, p_bucket: bucket, p_name: name, p_bytes: bytes, p_quota: limits.storageBytes,
  });
  if (reserved.error) throw reserved.error;
  if (!reserved.data) return fail(413, "O limite de armazenamento do estúdio foi atingido.");
  const signed = await client.storage.from(bucket).createSignedUploadUrl(temporary({ id, owner, name }));
  if (signed.error || !signed.data) {
    await client.from("director_uploads").delete().eq("id", id);
    throw signed.error ?? new Error("Storage");
  }
  return { uploadId: id, upload: signed.data.signedUrl };
}

async function validate(response: Response, ticket: Ticket) {
  if (!response.ok || !response.body) return fail(422, "O arquivo ainda não chegou ao armazenamento.");
  const extension = ticket.name.split(".").at(-1) ?? "";
  const image = ticket.bucket === "director-assets";
  const video = ticket.bucket === videoBucket;
  const contentType = response.headers.get("content-type")?.split(";")[0].trim();
  const allowed = image ? [extension === "jpg" ? "image/jpeg" : "image/" + extension] : video ? ["video/" + extension]
    : extension === "wav" ? ["audio/wav", "audio/x-wav", "audio/wave", "audio/vnd.wave"]
      : extension === "ogg" ? ["audio/ogg", "application/ogg"] : ["audio/mpeg", "audio/mp3"];
  const reader = response.body.getReader();
  const prefix = new Uint8Array(image ? Math.min(524288, ticket.max_bytes) : video ? Math.min(4096, ticket.max_bytes) : 12);
  const digest = image ? undefined : createHash("sha256");
  let size = 0;
  try {
    if (!contentType || !allowed.includes(contentType)) return fail(415, "O tipo declarado não corresponde ao formato do arquivo.");
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      if (size < prefix.length) prefix.set(chunk.value.subarray(0, prefix.length - size), size);
      size += chunk.value.byteLength;
      if (size > ticket.max_bytes) return fail(413, "O arquivo enviado excede o tamanho autorizado.");
      digest?.update(chunk.value);
    }
    const header = prefix.subarray(0, Math.min(prefix.length, size));
    if (image ? !validImageHeader(header, extension)
      : !(video ? validVideoHeader(header, extension) : validAudioHeader(header, extension)) || digest?.digest("hex") !== ticket.name.split(".")[0]) {
      return fail(415, image ? "Imagem inválida ou com dimensões acima do limite." :
        video ? "Vídeo inválido ou incompatível." : "O conteúdo do áudio não corresponde ao arquivo informado.");
    }
  } finally { await reader.cancel().catch(() => undefined); }
}

export async function finishUpload(owner: string, bucket: Bucket, id: string, signal: AbortSignal) {
  await limitRequest("upload-finish", owner, 36, 600);
  const client = db();
  const updated = await client.from("director_uploads").update({ state: "validating" }).eq("id", id).eq("owner", owner)
    .eq("bucket", bucket).eq("state", "open").gt("expires_at", new Date().toISOString()).select("*").maybeSingle<Ticket>();
  if (updated.error) throw updated.error;
  const ticket = updated.data ?? fail(404, "Envio inválido, expirado ou em validação.");
  const path = temporary(ticket);
  const storage = client.storage.from(bucket);
  let complete = false;
  try {
    const signed = await storage.createSignedUrl(path, 30);
    if (signed.error || !signed.data) return fail(422, "O arquivo ainda não chegou ao armazenamento. Tente novamente.");
    const response = await fetch(signed.data.signedUrl, { signal: AbortSignal.any([signal, AbortSignal.timeout(25000)]), cache: "no-store", redirect: "error" });
    await validate(response, ticket);
    const finalPath = owner + "/" + ticket.name;
    const moved = await storage.move(path, finalPath);
    if (moved.error) {
      if (bucket === "director-assets" || !(await storage.info(finalPath)).data) throw moved.error;
      const deleted = await storage.remove([path]);
      if (deleted.error) throw deleted.error;
    }
    complete = true;
    return ticket.name;
  } finally {
    // Keep a consumed ticket until the upload signature expires. If that URL is
    // replayed, its bytes remain in staging and the same cleanup removes them.
    if (!complete) await client.from("director_uploads").update({ state: "open" }).eq("id", id).eq("owner", owner);
  }
}
