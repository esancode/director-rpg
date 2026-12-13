import { z } from "zod";
import { configured, errorResponse, fail, limitRequest, owner } from "@/lib/server";

const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
const headers = { "Cache-Control": "private, no-store" };
const unavailable = "Este vídeo pode estar privado, removido ou indisponível para incorporação.";

function durationSeconds(value: unknown) {
  const parts = typeof value === "string" && value.match(/^P(?:(\d+)D)?T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);
  if (!parts) return null;
  return (+parts[1] || 0) * 86400 + (+parts[2] || 0) * 3600 + (+parts[3] || 0) * 60 + (+parts[4] || 0) || null;
}

export async function GET(req: Request) {
  try {
    if (configured() || process.env.VERCEL) await limitRequest("youtube-metadata", await owner(), 60, 600);
    const id = videoId.safeParse(new URL(req.url).searchParams.get("id"));
    if (!id.success) return fail(400, "Link do YouTube inválido.");
    const options = { cache: "no-store", redirect: "error", signal: AbortSignal.any([req.signal, AbortSignal.timeout(8000)]) } as const;
    const key = process.env.YOUTUBE_DATA_API_KEY;
    if (key) {
      const query = new URLSearchParams({ id: id.data, part: "snippet,contentDetails,status", key });
      const response = await fetch("https://youtube.googleapis.com/youtube/v3/videos?" + query, options);
      if (response.ok) {
        const data = await response.json();
        const video = data.items?.[0];
        if (!video?.snippet?.title) return fail(404, unavailable);
        const thumbnail = video.snippet.thumbnails;
        return Response.json({
          title: video.snippet.title, thumbnail: thumbnail?.medium?.url ?? thumbnail?.default?.url,
          duration: video.snippet.liveBroadcastContent === "none" ? durationSeconds(video.contentDetails?.duration) : null,
          restricted: video.status?.embeddable === false || video.contentDetails?.contentRating?.ytRating === "ytAgeRestricted",
        }, { headers });
      }
    }
    const query = new URLSearchParams({ url: "https://www.youtube.com/watch?v=" + id.data, format: "json" });
    const response = await fetch("https://www.youtube.com/oembed?" + query, options);
    if ([401, 403, 404].includes(response.status)) return fail(404, unavailable);
    if (!response.ok) return fail(502, "O YouTube não retornou os dados da faixa. Tente novamente.");
    const data = await response.json();
    if (typeof data.title !== "string" || !data.title.trim()) return fail(502, "O YouTube não retornou o título da faixa.");
    return Response.json({ title: data.title, thumbnail: data.thumbnail_url, duration: null }, { headers });
  } catch (error) {
    if (error instanceof TypeError || error instanceof DOMException) {
      return Response.json({ error: "Não foi possível conectar ao YouTube. Tente novamente." }, { status: 502, headers });
    }
    return errorResponse(error);
  }
}
