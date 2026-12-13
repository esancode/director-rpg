"use client";

import { confirmUpload, deleteLocalFile, localFile, saveLocalFile } from "./client";
import { musicFormats, musicMaxBytes, parseMusicLink, type MusicTrack } from "./music-model";

const audioExtensions: Record<string, keyof typeof musicFormats> = {
  "audio/mpeg": "mp3", "audio/mp3": "mp3", "audio/wav": "wav", "audio/x-wav": "wav",
  "audio/wave": "wav", "audio/vnd.wave": "wav", "audio/ogg": "ogg", "application/ogg": "ogg",
};

export async function importAudioLink(url: string, signal: AbortSignal) {
  const response = await fetch(url, { signal, mode: "cors", redirect: "error", credentials: "omit", referrerPolicy: "no-referrer" }).catch(error => {
    if (signal.aborted) throw error;
    throw new Error("Não foi possível acessar o áudio. Confira a conexão e se o servidor permite CORS, ou importe um arquivo.");
  });
  if (!response.ok || !response.body || response.status === 206) throw new Error("O arquivo de áudio está indisponível ou exige acesso.");
  if (response.url && parseMusicLink(response.url).kind !== "audio") throw new Error("Use um arquivo de áudio autorizado.");
  const type = (response.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase();
  const pathname = new URL(response.url || url).pathname;
  const fileName = pathname.split("/").at(-1) || "Áudio externo";
  const extension = audioExtensions[type] ?? (/^(?:application\/octet-stream)?$/.test(type) ? fileName.match(/\.(mp3|wav|ogg)$/i)?.[1].toLowerCase() : undefined);
  if (!extension) {
    void response.body.cancel();
    throw new Error("O link precisa apontar para um arquivo MP3, WAV ou OGG.");
  }
  const reader = response.body.getReader();
  const chunks: BlobPart[] = [];
  let bytes = 0;
  try {
    if (Number(response.headers.get("content-length")) > musicMaxBytes) throw new Error("O áudio excede 30 MB.");
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > musicMaxBytes) throw new Error("O áudio excede 30 MB.");
      chunks.push(new Uint8Array(chunk.value));
    }
  } finally { await reader.cancel().catch(() => undefined); }
  let name = fileName.replace(/\.(mp3|wav|ogg)$/i, "");
  try { name = decodeURIComponent(name); } catch { /* Use the original filename. */ }
  return musicMetadata(new File(chunks, name + "." + extension));
}

export async function musicMetadata(file: File) {
  const extension = file.name.split(".").at(-1)?.toLowerCase() as keyof typeof musicFormats | undefined;
  if (!extension || !Object.hasOwn(musicFormats, extension) || !file.size || file.size > musicMaxBytes) {
    throw new Error("Escolha um arquivo MP3, WAV ou OGG de até 30 MB.");
  }
  const blob = file.slice(0, file.size, musicFormats[extension]);
  const url = URL.createObjectURL(blob);
  const audio = new Audio();
  const duration = await new Promise<number>((resolve, reject) => {
    const cleanup = () => {
      window.clearTimeout(timer);
      audio.onerror = audio.onloadedmetadata = null;
      audio.removeAttribute("src"); audio.load(); URL.revokeObjectURL(url);
    };
    const fail = () => { cleanup(); reject(new Error("Seu navegador não conseguiu ler este áudio.")); };
    const timer = window.setTimeout(fail, 12000);
    audio.onerror = fail;
    audio.onloadedmetadata = () => {
      const seconds = audio.duration;
      if (!Number.isFinite(seconds) || seconds <= 0) { fail(); return; }
      cleanup();
      resolve(seconds);
    };
    audio.preload = "metadata";
    audio.src = url;
  });
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const name = file.name.slice(0, -(extension.length + 1)).trim().slice(0, 100) || "Nova faixa";
  return {
    asset: Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("") + "." + extension,
    blob, name, duration,
  };
}

export async function storeMusic(asset: string, blob: Blob, hosted: boolean) {
  if (!hosted) { await saveLocalFile(asset, blob); return; }
  const request = await fetch("/api/music", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asset, size: blob.size }),
  });
  const result = await request.json().catch(() => null);
  if (!request.ok || !result) throw new Error(result?.error ?? "Não foi possível preparar o envio da música.");
  if (result.exists) return;
  const body = new FormData();
  body.append("cacheControl", "120");
  body.append("", blob, asset);
  const upload = await fetch(result.upload, { method: "PUT", body });
  if (!upload.ok) throw new Error("Falha no envio da música. Confira o espaço do Storage e tente novamente.");
  await confirmUpload("/api/music", result.uploadId);
}

export async function removeMusicFile(asset: string, hosted: boolean) {
  if (!hosted) { await deleteLocalFile(asset); return; }
  const response = await fetch("/api/music?asset=" + encodeURIComponent(asset), { method: "DELETE" });
  if (!response.ok) throw new Error("A faixa saiu da biblioteca, mas o arquivo não pôde ser removido do Storage.");
}

export async function loadMusic(track: MusicTrack, hosted: boolean, signal: AbortSignal) {
  if (!track.asset) throw new Error("Associe um arquivo de áudio autorizado a esta faixa.");
  if (!hosted) {
    const file = await localFile(track.asset);
    if (!file) throw new Error("O arquivo desta faixa não está disponível neste navegador.");
    return file;
  }
  const path = "/api/music?asset=" + encodeURIComponent(track.asset);
  const request = await fetch(path, { signal });
  const ticket = await request.json().catch(() => null);
  if (!request.ok || !ticket?.url) throw new Error(ticket?.error ?? "O arquivo desta faixa não está disponível.");
  const response = await fetch(ticket.url, { signal }).catch(error => {
    if (signal.aborted) throw error;
    return fetch(path + "&source=1", { signal });
  });
  if (!response.ok) throw new Error("Não foi possível carregar a música.");
  return response.blob();
}
