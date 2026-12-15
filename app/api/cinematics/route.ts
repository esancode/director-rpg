import { cookies } from "next/headers";
import { DataPacket_Kind } from "livekit-server-sdk";
import { z } from "zod";
import { videoBucket, videoFile, videoMaxBytes } from "@/lib/cinematics";
import { inviteRole } from "@/lib/invites";
import { musicBucket, musicFile } from "@/lib/music-model";
import { directorLimits } from "@/lib/policy";
import { db, errorResponse, fail, guestCookie, hash, limitRequest, owner, readJson, requireOrigin,
  roomService, secretPattern, sessionIsActive, studioRow, uuidPattern } from "@/lib/server";
import { finishUpload, reserveUpload } from "@/lib/uploads";

const receipt = z.object({ session: z.uuid(), invite: z.string().regex(secretPattern), playbackId: z.uuid(),
  status: z.enum(["loading", "ready", "error"]) });

async function guestPlayback(session: string, invite: string, playbackId: string) {
  if (!uuidPattern.test(session) || !secretPattern.test(invite) || !uuidPattern.test(playbackId)) return fail(404, "Cinematic indisponível.");
  const row = await studioRow(session, "session_id");
  const current = row.state.session;
  const playback = current?.cinematic?.playback;
  if (!current || !sessionIsActive(current) || playback?.playbackId !== playbackId) return fail(404, "Cinematic indisponível.");
  const role = inviteRole(current, invite, Date.now(), directorLimits().inviteHours);
  const proof = (await cookies()).get(guestCookie(invite))?.value;
  if (!role || !proof) return fail(403, "Cinematic indisponível.");
  const identity = role.role === "spectator"
    ? "watch-" + hash(invite).slice(0, 12) + "-" + hash(proof).slice(0, 20)
    : current.requests.find(r => r.state === "approved" && r.slot === role.slot && r.secret === hash(proof))?.id;
  if (!identity || (role.role === "spectator" && !current.spectatorSeats?.[identity])) return fail(403, "Cinematic indisponível.");
  return { owner: row.owner, identity, playback };
}

export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const input = await readJson(req, 4096);
    const report = receipt.safeParse(input);
    if (report.success) {
      const { session, invite, playbackId, status } = report.data;
      const { identity } = await guestPlayback(session, invite, playbackId);
      await limitRequest("cinematic-ready", identity, 20, 60);
      await roomService().sendData(session, new TextEncoder().encode(JSON.stringify({ playbackId, identity, status })),
        DataPacket_Kind.RELIABLE, { topic: "director-cinematic-ready", destinationIdentities: ["host"] });
      return new Response(null, { status: 204 });
    }
    const identity = await owner();
    const parsed = z.object({ asset: videoFile, size: z.number().int().positive().max(videoMaxBytes) }).safeParse(input);
    if (!parsed.success) return fail(400, "Importe um vídeo MP4 ou WebM de até 50 MB.");
    const { asset, size } = parsed.data;
    if ((await db().storage.from(videoBucket).info(identity + "/" + asset)).data) return Response.json({ exists: true });
    return Response.json(await reserveUpload(identity, videoBucket, asset, size));
  } catch (error) { return errorResponse(error); }
}

export async function PUT(req: Request) {
  try {
    requireOrigin(req);
    const identity = await owner();
    const parsed = z.object({ uploadId: z.uuid() }).safeParse(await readJson(req, 4096));
    if (!parsed.success) return fail(400, "Envio inválido.");
    return Response.json({ name: await finishUpload(identity, videoBucket, parsed.data.uploadId, req.signal) });
  } catch (error) { return errorResponse(error); }
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const isMusic = params.get("kind") === "music";
    const asset = (isMusic ? musicFile : videoFile).safeParse(params.get("asset"));
    if (!asset.success) return fail(404, "Cinematic indisponível.");
    const session = params.get("session");
    let identity: string;
    if (session) {
      const guest = await guestPlayback(session, params.get("invite") ?? "", params.get("playback") ?? "");
      if (asset.data !== (isMusic ? guest.playback.musicAssetId : guest.playback.videoAssetId)) return fail(404, "Cinematic indisponível.");
      identity = guest.owner;
    } else identity = await owner();
    const { data, error } = await db().storage.from(isMusic ? musicBucket : videoBucket).createSignedUrl(identity + "/" + asset.data, 900);
    if (error || !data) return fail(404, "Mídia da cinematic indisponível.");
    return new Response(null, { status: 307, headers: { Location: data.signedUrl,
      "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" } });
  } catch (error) { return errorResponse(error); }
}
