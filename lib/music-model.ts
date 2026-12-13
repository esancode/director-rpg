import { z } from "zod";
import { publicHttps } from "./policy.ts";

export const musicTrackName = "director-music";
export const musicBucket = "director-music";
export const musicMaxBytes = 30 * 1024 * 1024;
export const musicFormats = { mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg" } as const;
export const musicFile = z.string().regex(/^[a-f0-9]{64}\.(mp3|wav|ogg)$/);
const volume = z.number().min(0).max(1);
const title = z.string().trim().min(1).max(100);
const httpsUrl = z.url({ protocol: /^https$/ }).max(4096).refine(url => !!publicHttps(url));
const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
export const musicSourceSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("audio"), url: httpsUrl, originalName: title }),
  z.object({ kind: z.literal("youtube"), url: httpsUrl, videoId, platform: z.enum(["YouTube", "YouTube Music"]), audioUrl: httpsUrl.optional() }),
]);
export type MusicSource = z.infer<typeof musicSourceSchema>;

export function parseMusicLink(input: string) {
  const url = new URL(httpsUrl.parse(input.trim()));
  if (!publicHttps(url.href)) throw new Error("Use um link HTTPS público sem credenciais.");
  const host = url.hostname;
  const youtube = ["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"].includes(host);
  if (youtube) {
    const candidate = host === "youtu.be" ? url.pathname.split("/")[1]
      : url.pathname === "/watch" ? url.searchParams.get("v") : url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)\/?$/)?.[1];
    const result = videoId.safeParse(candidate);
    if (!result.success) throw new Error("Cole o link de um vídeo ou faixa do YouTube.");
    return { kind: "youtube", url: url.href, videoId: result.data, platform: host === "music.youtube.com" ? "YouTube Music" : "YouTube" } as const;
  }
  if (/(^|\.)(youtube\.com|youtu\.be|youtube-nocookie\.com|googlevideo\.com)$/.test(host)) {
    throw new Error("Use o link original do vídeo do YouTube.");
  }
  url.hash = "";
  return { kind: "audio", url: url.href } as const;
}

export const musicTrackSchema = z.object({
  id: z.uuid(), asset: musicFile.optional(), source: musicSourceSchema.optional(), name: title, duration: z.number().positive().nullable(),
  volume, repeat: z.boolean(), importedAt: z.number().int().positive(),
}).refine(track => track.asset ? track.duration !== null : track.source?.kind === "youtube" && track.duration === null);
const musicListSchema = z.object({ id: z.uuid(), name: title, trackIds: z.array(z.uuid()).max(150) });
const musicMixSchema = z.object({ volume: volume.optional(), crossfade: z.number().min(0).max(15).optional() });
export const musicCommand = [
  z.object({ action: z.literal("music-add"), track: musicTrackSchema }),
  z.object({ action: z.literal("music-edit"), id: z.uuid(), values: z.object({ name: title.optional(), volume: volume.optional(), repeat: z.boolean().optional() }) }),
  z.object({ action: z.literal("music-attach"), id: z.uuid(), asset: musicFile, duration: z.number().positive(), audioUrl: httpsUrl.optional() }),
  z.object({ action: z.literal("music-remove"), id: z.uuid() }),
  z.object({ action: z.literal("music-move"), id: z.uuid(), direction: z.union([z.literal(-1), z.literal(1)]) }),
  z.object({ action: z.literal("music-mix"), values: musicMixSchema }),
  z.object({ action: z.literal("music-list"), list: musicListSchema }),
  z.object({ action: z.literal("music-list-remove"), id: z.uuid() }),
] as const;
export type MusicCommand = z.infer<(typeof musicCommand)[number]>;
export type MusicTrack = z.infer<typeof musicTrackSchema>;
export type MusicList = z.infer<typeof musicListSchema>;
export type MusicLibrary = { tracks: MusicTrack[]; lists: MusicList[]; volume: number; crossfade: number };
export const emptyMusic: MusicLibrary = { tracks: [], lists: [], volume: .65, crossfade: 5 };

export function updateMusic(library: MusicLibrary | undefined, command: MusicCommand): MusicLibrary {
  const current = library ?? emptyMusic;
  switch (command.action) {
    case "music-add": {
      const { asset, source } = command.track;
      if (current.tracks.some(track => track.id === command.track.id ||
        (source ? source.kind === "youtube"
          ? track.source?.kind === "youtube" && track.source.videoId === source.videoId
          : track.source?.kind === "audio" && (track.source.url === source.url || !!asset && track.asset === asset)
          : !!asset && track.asset === asset))) return current;
      if (current.tracks.length >= 150) throw new Error("A biblioteca atingiu o limite de 150 faixas.");
      return { ...current, tracks: [...current.tracks, command.track] };
    }
    case "music-attach": {
      const track = current.tracks.find(track => track.id === command.id);
      if (!track || track.asset || track.source?.kind !== "youtube") throw new Error("Esta faixa já tem áudio ou foi removida.");
      const source = command.audioUrl ? { ...track.source, audioUrl: command.audioUrl } : track.source;
      return { ...current, tracks: current.tracks.map(item =>
        item === track ? { ...item, source, asset: command.asset, duration: command.duration } : item) };
    }
    case "music-edit":
      return { ...current, tracks: current.tracks.map(track => track.id === command.id ? { ...track, ...command.values } : track) };
    case "music-remove":
      return {
        ...current, tracks: current.tracks.filter(track => track.id !== command.id),
        lists: current.lists.map(list => ({ ...list, trackIds: list.trackIds.filter(id => id !== command.id) })),
      };
    case "music-move": {
      const index = current.tracks.findIndex(track => track.id === command.id);
      const target = index + command.direction;
      if (index < 0 || target < 0 || target >= current.tracks.length) return current;
      const tracks = current.tracks.slice();
      [tracks[index], tracks[target]] = [tracks[target], tracks[index]];
      return { ...current, tracks };
    }
    case "music-mix":
      return { ...current, ...command.values };
    case "music-list": {
      const existing = current.lists.some(list => list.id === command.list.id);
      if (!existing && current.lists.length >= 24) throw new Error("A biblioteca atingiu o limite de 24 listas.");
      const ids = new Set(current.tracks.map(track => track.id));
      const list = { ...command.list, trackIds: [...new Set(command.list.trackIds)].filter(id => ids.has(id)) };
      return { ...current, lists: existing ? current.lists.map(item => item.id === list.id ? list : item) : [...current.lists, list] };
    }
    case "music-list-remove":
      return { ...current, lists: current.lists.filter(list => list.id !== command.id) };
  }
}
