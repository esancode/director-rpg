import { z } from "zod";
import { musicFile } from "./music-model.ts";

export const videoBucket = "director-video";
export const videoMaxBytes = 50 * 1024 * 1024;
export const videoFile = z.string().regex(/^[a-f0-9]{64}\.(mp4|webm)$/);
export const maxCinematicMs = 3_600_000;
export const timeMs = z.number().int().min(0).max(maxCinematicMs);
const volume = z.number().min(0).max(1);
const cueSchema = z.object({
  id: z.uuid(), text: z.string().trim().min(1).max(4000), startMs: timeMs, endMs: timeMs,
  privateInstruction: z.string().max(1000).optional(),
});
const pauseSchema = z.object({
  id: z.uuid(), timeMs, privateNote: z.string().max(1000).optional(), pauseMusic: z.boolean(),
});
export const cinematicSchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(100), videoAssetId: videoFile,
  thumbnailAssetId: z.string().regex(/^[a-f0-9-]{36}\.(png|jpg|webp)$/).optional(),
  durationMs: timeMs.positive(), videoVolume: volume, musicAssetId: musicFile.optional(), musicVolume: volume,
  musicOffsetMs: timeMs, musicStartMs: timeMs.optional(), musicLoop: z.boolean().optional(), fadeInMs: timeMs.max(12000), fadeOutMs: timeMs.max(12000),
  hideCameras: z.boolean(), hideOverlay: z.boolean(), tableMusic: z.enum(["keep", "pause", "duck"]),
  endBehavior: z.enum(["return", "freeze", "nextScene"]), nextSceneId: z.uuid().optional(),
  narration: z.array(cueSchema).max(250), pauseMarkers: z.array(pauseSchema).max(100),
  createdAt: z.iso.datetime(), updatedAt: z.iso.datetime(),
}).check(ctx => {
  if (!validNarration(ctx.value.narration, ctx.value.durationMs) ||
    ctx.value.narration.reduce((total, cue) => total + cue.text.length + (cue.privateInstruction?.length ?? 0), 0) > 80_000 ||
    (ctx.value.musicStartMs ?? 0) >= ctx.value.durationMs ||
    ctx.value.pauseMarkers.some(marker => marker.timeMs >= ctx.value.durationMs) ||
    new Set(ctx.value.pauseMarkers.map(marker => marker.timeMs)).size !== ctx.value.pauseMarkers.length ||
    new Set(ctx.value.pauseMarkers.map(marker => marker.id)).size !== ctx.value.pauseMarkers.length) {
    ctx.issues.push({ code: "custom", input: ctx.value, message: "Revise a duração, os intervalos e as sobreposições." });
  }
});
export type Cinematic = z.infer<typeof cinematicSchema>;
export type NarrationCue = z.infer<typeof cueSchema>;
export type PauseMarker = z.infer<typeof pauseSchema>;

export const cinematicCommands = [
  z.object({ action: z.literal("cinematic-save"), cinematic: cinematicSchema }),
  z.object({ action: z.literal("cinematic-remove"), id: z.uuid() }),
  z.object({ action: z.literal("cinematic-prepare"), session: z.uuid(), id: z.uuid(), playbackId: z.uuid() }),
  z.object({ action: z.literal("cinematic-control"), session: z.uuid(), playbackId: z.uuid(),
    revision: z.number().int().nonnegative(), control: z.enum(["start", "pause", "resume", "seek", "stop", "ended", "mute", "loop-music", "music-volume"]),
    positionMs: timeMs.optional(), holdMusic: z.boolean().optional(), musicVolume: volume.optional() })
    .refine(command => command.control !== "music-volume" || command.musicVolume !== undefined),
] as const;
export type CinematicCommand = z.infer<(typeof cinematicCommands)[number]>;
export type CinematicControl = Extract<CinematicCommand, { action: "cinematic-control" }>;
export type PublicCinematicPlayback = {
  playbackId: string; videoAssetId: string; musicAssetId?: string;
  durationMs: number; videoVolume: number; musicVolume: number; musicOffsetMs: number;
  musicStartMs?: number;
  musicLoop?: boolean;
  fadeInMs: number; fadeOutMs: number; hideCameras: boolean; hideOverlay: boolean;
  status: "loading" | "playing" | "paused" | "ended";
  positionMs: number; serverTimestampMs: number; revision: number;
  musicMuted: boolean; holdMusic: boolean; musicShiftMs: number;
  exit?: { mode: "dissolve" | "fade"; duration: number; startsAt: number };
};
export type SessionCinematic = { id: string; playback: PublicCinematicPlayback };

export function publicCinematic(c: Cinematic, playbackId: string, now: number): PublicCinematicPlayback {
  return { playbackId, videoAssetId: c.videoAssetId, musicAssetId: c.musicAssetId,
    durationMs: c.durationMs, videoVolume: c.videoVolume, musicVolume: c.musicVolume, musicOffsetMs: c.musicOffsetMs, musicStartMs: c.musicStartMs,
    musicLoop: c.musicLoop,
    fadeInMs: c.fadeInMs, fadeOutMs: c.fadeOutMs, hideCameras: c.hideCameras, hideOverlay: c.hideOverlay,
    status: "loading", positionMs: 0, serverTimestampMs: now, revision: 0, musicMuted: false, holdMusic: true, musicShiftMs: 0 };
}

export function cinematicPosition(playback: PublicCinematicPlayback, now: number) {
  const elapsed = playback.status === "playing" ? Math.max(0, now - playback.serverTimestampMs) : 0;
  return Math.min(playback.durationMs, playback.positionMs + elapsed);
}

export function cinematicMusicElapsed(playback: PublicCinematicPlayback, now: number) {
  const advancing = playback.status === "playing" ||
    (playback.status === "paused" && !playback.holdMusic) ||
    (playback.status === "ended" && repeatsCinematicMusic(playback));
  const position = playback.positionMs + (advancing ? Math.max(0, now - playback.serverTimestampMs) : 0);
  return (playback.status === "playing" && !repeatsCinematicMusic(playback) ? Math.min(position, playback.durationMs) : position) +
    playback.musicShiftMs - (playback.musicStartMs ?? 0);
}

export function repeatsCinematicMusic(playback: PublicCinematicPlayback) {
  return !!playback.musicAssetId && !!playback.musicLoop;
}

export function playsCinematicMusic(playback: PublicCinematicPlayback, now: number) {
  const repeat = repeatsCinematicMusic(playback);
  const playing = (playback.status === "playing" && now >= playback.serverTimestampMs &&
    (repeat || cinematicPosition(playback, now) < playback.durationMs)) ||
    (playback.status === "paused" && !playback.holdMusic) || (playback.status === "ended" && repeat);
  return playing && cinematicMusicElapsed(playback, now) >= 0;
}

export function cinematicMusicPosition(playback: PublicCinematicPlayback, now: number) {
  return Math.max(0, cinematicMusicElapsed(playback, now) + playback.musicOffsetMs);
}

export function loopPosition(seconds: number, duration: number) {
  return Number.isFinite(duration) && duration > 0 ? seconds % duration : 0;
}

export function mediaFade(position: number, duration: number, fadeIn: number, fadeOut: number) {
  return Math.max(0, Math.min(1, fadeIn ? position / fadeIn : 1, fadeOut ? (duration - position) / fadeOut : 1));
}

export function controlCinematic(current: PublicCinematicPlayback, command: CinematicControl, now: number): PublicCinematicPlayback | undefined {
  if (current.playbackId !== command.playbackId || current.revision !== command.revision) {
    throw new Error("A reprodução mudou. Tente novamente.");
  }
  if (command.control === "stop") return undefined;
  if ((command.control === "start" && current.status !== "loading") ||
    (command.control === "resume" && current.status !== "paused") ||
    ((command.control === "pause" || command.control === "ended") && current.status !== "playing") ||
    (command.control === "seek" && (current.status === "loading" || current.status === "ended"))) {
    throw new Error("A reprodução mudou. Tente novamente.");
  }
  const revision = current.revision + 1;
  if (command.control === "mute") return { ...current, revision, musicMuted: !current.musicMuted };
  if (command.control === "loop-music") return { ...current, revision, musicLoop: !current.musicLoop };
  if (command.control === "music-volume") {
    const level = volume.parse(command.musicVolume);
    return { ...current, revision, musicVolume: level };
  }
  const positionMs = Math.min(current.durationMs, command.positionMs ?? cinematicPosition(current, now));
  const resetMusic = command.control === "seek" || command.control === "start";
  const musicShiftMs = resetMusic ? 0 : current.musicShiftMs +
    (current.status === "paused" && !current.holdMusic ? Math.max(0, now - current.serverTimestampMs) : 0);
  if (command.control === "ended") return { ...current, revision, status: "ended", positionMs: current.durationMs,
    serverTimestampMs: Math.min(now, current.serverTimestampMs + current.durationMs - current.positionMs), holdMusic: true, musicShiftMs };
  if (command.control === "pause") return { ...current, revision, status: "paused", positionMs, serverTimestampMs: now,
    holdMusic: command.holdMusic ?? true, musicShiftMs };
  const playing = command.control === "start" || command.control === "resume" || current.status === "playing";
  return { ...current, revision, status: playing ? "playing" : "paused", positionMs,
    serverTimestampMs: playing ? now + 550 : now, holdMusic: true, musicShiftMs };
}

export function validNarration(cues: readonly NarrationCue[], durationMs: number) {
  return new Set(cues.map(c => c.id)).size === cues.length && cues.every((cue, index) =>
    cue.startMs >= (cues[index - 1]?.endMs ?? 0) && cue.endMs > cue.startMs && cue.endMs <= durationMs);
}

export function distributeNarration(text: string, durationMs: number, locale: string): NarrationCue[] {
  const segmenter = new Intl.Segmenter(locale, { granularity: "sentence" });
  const sentences = text.split(/\r?\n/).flatMap(line => Array.from(segmenter.segment(line), item => item.segment.trim()))
    .filter(Boolean).flatMap(sentence => sentence.match(/[\s\S]{1,4000}/g) ?? []).slice(0, Math.min(250, durationMs));
  const words = (sentence: string) => sentence.trim().split(/\s+/).length;
  const total = sentences.reduce((result, sentence) => result + words(sentence), 0);
  let used = 0, startMs = 0;
  return sentences.map((text, index) => {
    used += words(text);
    const endMs = Math.max(startMs + 1, Math.min(durationMs - (sentences.length - index - 1), Math.round(used * durationMs / total)));
    const cue = { id: crypto.randomUUID(), text, startMs, endMs };
    startMs = endMs;
    return cue;
  });
}

export function cueAt(cues: readonly NarrationCue[], ms: number) {
  return cues.findIndex(cue => cue.startMs <= ms && ms < cue.endMs);
}

export function dramaticPause(markers: readonly PauseMarker[], previous: number, position: number, consumed: ReadonlySet<string>) {
  return [...markers].filter(marker => marker.timeMs >= previous && marker.timeMs <= position && !consumed.has(marker.id))
    .sort((a, b) => a.timeMs - b.timeMs)[0];
}
