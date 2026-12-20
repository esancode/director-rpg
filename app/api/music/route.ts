import { z } from "zod";
import { musicBucket, musicFile, musicMaxBytes } from "@/lib/music-model";
import { usesMusicAsset } from "@/lib/campaigns";
import { db, errorResponse, fail, owner, readJson, requireOrigin, studioRow } from "@/lib/server";
import { finishUpload, reserveUpload } from "@/lib/uploads";

const uploadInfo = z.object({ asset: musicFile, size: z.number().int().positive().max(musicMaxBytes) });
export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const identity = await owner();
    const parsed = uploadInfo.safeParse(await readJson(req, 4096));
    const { asset, size } = parsed.success ? parsed.data : fail(400, "Importe MP3, WAV ou OGG de até 30 MB.");
    const bucket = db().storage.from(musicBucket);
    const path = identity + "/" + asset;
    if ((await bucket.info(path)).data) return Response.json({ exists: true });
    return Response.json(await reserveUpload(identity, musicBucket, asset, size));
  } catch (error) { return errorResponse(error); }
}
export async function PUT(req: Request) {
  try {
    requireOrigin(req);
    const parsed = z.object({ uploadId: z.uuid() }).safeParse(await readJson(req, 4096));
    if (!parsed.success) return fail(400, "Envio inválido.");
    return Response.json({ name: await finishUpload(await owner(), musicBucket, parsed.data.uploadId, req.signal) });
  } catch (error) { return errorResponse(error); }
}

export async function GET(req: Request) {
  try {
    const identity = await owner();
    const params = new URL(req.url).searchParams;
    const parsed = musicFile.safeParse(params.get("asset"));
    const asset = parsed.success ? parsed.data : fail(404, "Faixa indisponível.");
    const { state } = await studioRow(identity);
    if (!state.music?.tracks.some(track => track.asset === asset) &&
      !state.cinematics?.some(cinematic => cinematic.musicAssetId === asset)) return fail(404, "Faixa indisponível.");
    const { data, error } = await db().storage.from(musicBucket).createSignedUrl(identity + "/" + asset, 120);
    if (error || !data) return fail(404, "Arquivo de áudio indisponível.");
    if (params.get("source") === "1") {
      const original = await fetch(data.signedUrl, { signal: req.signal, cache: "no-store", redirect: "error" });
      if (!original.ok || !original.body) return fail(404, "Arquivo de áudio indisponível.");
      return new Response(original.body, { headers: {
        "Content-Type": original.headers.get("content-type") ?? "application/octet-stream",
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      } });
    }
    return Response.json({ url: data.signedUrl }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (error) { return errorResponse(error); }
}

export async function DELETE(req: Request) {
  try {
    requireOrigin(req);
    const identity = await owner();
    const parsed = musicFile.safeParse(new URL(req.url).searchParams.get("asset"));
    const asset = parsed.success ? parsed.data : fail(404, "Faixa indisponível.");
    const { state } = await studioRow(identity);
    if (usesMusicAsset(state, asset)) return fail(409, "O arquivo ainda é usado por outra faixa ou campanha.");
    const { error } = await db().storage.from(musicBucket).remove([identity + "/" + asset]);
    if (error) throw error;
    return Response.json({ ok: true });
  } catch (error) { return errorResponse(error); }
}
