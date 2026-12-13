import { cookies } from "next/headers";
import { z } from "zod";
import { assetNames, id, stageOf } from "@/lib/model";
import { directorLimits } from "@/lib/policy";
import { inviteRole } from "@/lib/invites";
import { bucket, db, errorResponse, fail, guestCookie, hash, owner, readJson, requireOrigin, secretPattern, sessionIsActive, studioRow, uuidPattern } from "@/lib/server";
import { finishUpload, reserveUpload } from "@/lib/uploads";

const formats = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" } as const;
const uploadInfo = z.object({
  type: z.enum(["image/png", "image/jpeg", "image/webp"]),
  size: z.number().int().min(1).max(20 * 1024 * 1024),
});

export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const identity = await owner();
    const parsed = uploadInfo.safeParse(await readJson(req, 4096));
    const image = parsed.success ? parsed.data : fail(400, "Use PNG, JPG ou WebP de até 20 MB.");
    const name = id() + "." + formats[image.type];
    return Response.json({ name, ...await reserveUpload(identity, bucket, name, image.size) });
  } catch (error) { return errorResponse(error); }
}
export async function PUT(req: Request) {
  try {
    requireOrigin(req);
    const parsed = z.object({ uploadId: z.uuid() }).safeParse(await readJson(req, 4096));
    if (!parsed.success) return fail(400, "Envio inválido.");
    return Response.json({ name: await finishUpload(await owner(), bucket, parsed.data.uploadId, req.signal) });
  } catch (error) { return errorResponse(error); }
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const name = params.get("name") ?? "";
    const extension = /^[a-f0-9-]{36}\.(png|jpg|webp)$/.exec(name)?.[1];
    if (!extension) return fail(404, "Imagem indisponível.");
    const session = params.get("session");
    let identity: string;
    if (session) {
      const invite = params.get("invite") ?? "";
      if (!uuidPattern.test(session) || !secretPattern.test(invite)) fail(404, "Imagem indisponível.");
      const row = await studioRow(session, "session_id");
      const current = row.state.session!;
      if (!sessionIsActive(current)) return fail(404, "Imagem indisponível.");
      const role = inviteRole(current, invite, Date.now(), directorLimits().inviteHours);
      const proof = (await cookies()).get(guestCookie(invite))?.value;
      const approved = proof && current.requests.some(r => r.state === "approved" && r.secret === hash(proof) && current.slots[r.slot] === invite);
      const stage = stageOf(row.state, true);
      const used = assetNames(stage.overlay).has(name) || assetNames(stage.visualTransition?.from ?? null).has(name);
      if (!role || !(approved || role.role === "spectator") || !used) fail(404, "Imagem indisponível.");
      identity = row.owner;
    } else identity = await owner();
    const { data, error } = await db().storage.from(bucket).createSignedUrl(identity + "/" + name, 120);
    if (error || !data) return fail(404, "Imagem indisponível.");
    if (!session && params.get("editorSource") === "1") {
      const original = await fetch(data.signedUrl, { signal: req.signal, cache: "no-store", redirect: "error" });
      if (!original.ok || !original.body) return fail(404, "Imagem indisponível.");
      return new Response(original.body, { headers: {
        "Content-Type": extension === "jpg" ? "image/jpeg" : "image/" + extension,
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      } });
    }
    return new Response(null, { status: 307, headers: { Location: data.signedUrl, "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) { return errorResponse(error); }
}
