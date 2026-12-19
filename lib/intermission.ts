import { z } from "zod";
import { controlCinematic, videoFile } from "./cinematics.ts";
import { imageAsset, type Studio } from "./model.ts";
import { musicFile } from "./music-model.ts";

const presentation = z.object({
  media: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("image"), asset: imageAsset }),
    z.object({ kind: z.literal("video"), asset: videoFile }),
  ]).nullable(),
  music: z.object({ asset: musicFile, volume: z.number().min(0).max(1) }).nullable(),
});
export type WaitingScreen = z.infer<typeof presentation>;
export type PublicWaiting = WaitingScreen & { startedAt: number };
export type SessionWaiting = PublicWaiting & { resumePlaybackId?: string };

export const waitingCommands = [
  z.object({ action: z.literal("waiting-settings"), screen: presentation.partial() }),
  z.object({ action: z.literal("waiting-toggle"), session: z.uuid(), paused: z.boolean() }),
] as const;
export type WaitingCommand = z.infer<(typeof waitingCommands)[number]>;

export function publicWaiting(waiting: SessionWaiting | undefined): PublicWaiting | undefined {
  if (!waiting) return;
  return { startedAt: waiting.startedAt, media: waiting.media, music: waiting.music };
}

export function changeWaiting(studio: Studio, command: WaitingCommand, now = Date.now()) {
  if (command.action === "waiting-settings") {
    studio.waitingScreen = { media: null, music: null, ...studio.waitingScreen, ...command.screen };
    return;
  }
  const session = studio.session;
  if (!session || session.id !== command.session) throw new Error("A sessão foi alterada.");
  if (command.paused === !!session.waiting) return;
  const cinematic = session.cinematic;
  const playback = cinematic?.playback;
  if (command.paused) {
    session.waiting = { media: null, music: null, ...studio.waitingScreen, startedAt: now };
    if (cinematic && playback?.status === "playing") {
      cinematic.playback = controlCinematic(playback, { action: "cinematic-control", session: session.id,
        playbackId: playback.playbackId, revision: playback.revision, control: "pause", holdMusic: true }, now)!;
      session.waiting.resumePlaybackId = playback.playbackId;
    }
  } else {
    if (cinematic && playback?.status === "paused" && session.waiting?.resumePlaybackId === playback.playbackId) {
      cinematic.playback = controlCinematic(playback, { action: "cinematic-control", session: session.id,
        playbackId: playback.playbackId, revision: playback.revision, control: "resume" }, now)!;
    }
    delete session.waiting;
  }
}
