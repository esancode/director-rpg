import assert from "node:assert/strict";
import { test } from "node:test";
import { changeCinematic } from "../lib/cinematic-state.ts";
import { sampleClock } from "../lib/cinematic-clock.ts";
import { cinematicMusicElapsed, cinematicMusicPosition, cinematicPosition, cinematicSchema, controlCinematic, cueAt,
  distributeNarration, dramaticPause, loopPosition, playsCinematicMusic, publicCinematic, validNarration, type Cinematic, type CinematicControl } from "../lib/cinematics.ts";
import { changeWaiting, publicWaiting } from "../lib/intermission.ts";
import { changeCampaign, usesMusicAsset } from "../lib/campaigns.ts";
import { newStudio, stageOf } from "../lib/model.ts";
import { validVideoHeader } from "../lib/upload-format.ts";

const sessionId = "4a810a50-5a00-45ec-82a2-111111111111";
const playbackId = "4a810a50-5a00-45ec-82a2-222222222222";
const videoAssetId = "a".repeat(64) + ".webm";
const musicAssetId = "b".repeat(64) + ".mp3";
const cue = { id: crypto.randomUUID(), text: "Roteiro particular", privateInstruction: "Instrução particular", startMs: 1000, endMs: 2000 };
const pause = { id: crypto.randomUUID(), timeMs: 58_950, privateNote: "Nota particular", pauseMusic: true };
const initial: Cinematic = {
  id: crypto.randomUUID(), name: "Nome particular", videoAssetId, musicAssetId, durationMs: 59_000,
  videoVolume: 1, musicVolume: .6, musicOffsetMs: 300, fadeInMs: 500, fadeOutMs: 700, hideCameras: true,
  hideOverlay: true, tableMusic: "duck", endBehavior: "return", narration: [cue], pauseMarkers: [pause],
  createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(),
};
const command = (control: CinematicControl["control"], revision: number, positionMs?: number): CinematicControl =>
  ({ action: "cinematic-control", control, revision, positionMs, playbackId, session: sessionId });

test("pausa congela a cinematic em curso e mantém a configuração privada da campanha", () => {
  const studio = newStudio();
  studio.session = { id: sessionId, startedAt: 1, slots: {}, spectator: null, requests: [], capture: null };
  changeCinematic(studio, { action: "cinematic-save", cinematic: initial });
  changeCinematic(studio, { action: "cinematic-prepare", session: sessionId, id: initial.id, playbackId }, 1_000);
  changeCinematic(studio, command("start", 0), 2_000);
  changeWaiting(studio, { action: "waiting-settings", screen: { media: { kind: "video", asset: videoAssetId }, music: { asset: musicAssetId, volume: .7 } } });
  changeWaiting(studio, { action: "waiting-toggle", session: sessionId, paused: true }, 5_550);
  assert.equal(studio.session.cinematic?.playback.status, "paused");
  assert.equal(studio.session.cinematic?.playback.positionMs, 3_000);
  assert.deepEqual(publicWaiting(studio.session.waiting), {
    media: { kind: "video", asset: videoAssetId }, music: { asset: musicAssetId, volume: .7 }, startedAt: 5_550,
  });
  assert.equal(stageOf(studio, true).waiting, undefined);
  assert.throws(() => changeCinematic(studio, command("resume", 2)), /Retome a campanha/);
  changeWaiting(studio, { action: "waiting-settings", screen: { music: null } });
  assert.equal(studio.session.waiting?.music?.asset, musicAssetId);
  changeWaiting(studio, { action: "waiting-toggle", session: sessionId, paused: false }, 9_000);
  assert.equal(studio.session.waiting, undefined);
  assert.equal(studio.session.cinematic?.playback.status, "playing");
  assert.equal(cinematicPosition(studio.session.cinematic!.playback, 9_550), 3_000);
});

test("repetição da música da cinematic preserva posição e relógio do vídeo", () => {
  const prepared = publicCinematic(initial, playbackId, 1000);
  const playing = controlCinematic(prepared, command("start", 0), 2_000)!;
  const repeated = controlCinematic(playing, command("loop-music", 1), 20_000)!;
  assert.equal(repeated.musicLoop, true);
  assert.equal(cinematicPosition(repeated, 20_000), cinematicPosition(playing, 20_000));
  assert.equal(loopPosition(26, 10), 6);
  assert.equal(loopPosition(20, 10), 0);
  assert.equal(controlCinematic(repeated, command("loop-music", 2), 21_000)?.musicLoop, false);
});

test("a trilha em loop mantém seu relógio no último quadro até encerrar a cinematic", () => {
  const studio = newStudio();
  const previous = studio.active;
  const nextSceneId = studio.overlays.find(scene => scene.id !== previous)!.id;
  studio.session = { id: sessionId, startedAt: 1, slots: {}, spectator: null, requests: [], capture: null };
  changeCinematic(studio, { action: "cinematic-save", cinematic: { ...initial, musicLoop: true, endBehavior: "nextScene", nextSceneId } });
  changeCinematic(studio, { action: "cinematic-prepare", session: sessionId, id: initial.id, playbackId }, 1_000);
  changeCinematic(studio, command("start", 0), 2_000);
  const playing = stageOf(studio, true).cinematic!;
  assert.equal(playsCinematicMusic(playing, 2_500), false);
  assert.equal(playsCinematicMusic(playing, 62_000), true);
  changeCinematic(studio, command("ended", 1), 62_000);
  const held = stageOf(studio, true).cinematic!;
  assert.equal(held.status, "ended");
  assert.equal(studio.active, previous);
  assert.equal(cinematicMusicPosition(held, 62_000), cinematicMusicPosition(playing, 62_000));
  assert.equal(cinematicPosition(held, 66_000), initial.durationMs);
  assert.equal(playsCinematicMusic(held, 66_000), true);
  assert.equal(cinematicMusicPosition(held, 66_000), cinematicMusicPosition(held, 62_000) + 4_000);
  changeCinematic(studio, command("stop", 2), 66_000);
  assert.equal(stageOf(studio, true).cinematic, undefined);
});

test("o volume ao vivo chega ao palco sem alterar o relógio nem o volume salvo", () => {
  const studio = newStudio();
  studio.session = { id: sessionId, startedAt: 1, slots: {}, spectator: null, requests: [], capture: null };
  changeCinematic(studio, { action: "cinematic-save", cinematic: { ...initial, musicLoop: true } });
  changeCinematic(studio, { action: "cinematic-prepare", session: sessionId, id: initial.id, playbackId }, 1_000);
  changeCinematic(studio, command("start", 0), 2_000);
  const before = stageOf(studio, true).cinematic!;
  changeCinematic(studio, { ...command("music-volume", 1), musicVolume: 0 }, 4_000);
  const after = stageOf(studio, true).cinematic!;
  assert.deepEqual(after, { ...before, musicVolume: 0, revision: 2 });
  assert.equal(studio.cinematics?.[0].musicVolume, initial.musicVolume);
  assert.throws(() => changeCinematic(studio, { ...command("music-volume", 2), musicVolume: 1.5 }), /<=1/);
});

test("o roteiro persiste na campanha e jamais entra no estado distribuído", () => {
  const studio = newStudio();
  changeCinematic(studio, { action: "cinematic-save", cinematic: initial });
  const persisted: typeof studio = JSON.parse(JSON.stringify(studio));
  assert.deepEqual(persisted.cinematics?.[0].narration, [cue]);
  assert.equal(usesMusicAsset(persisted, musicAssetId), true);
  persisted.session = { id: sessionId, startedAt: 1, slots: {}, spectator: null, requests: [], capture: null };
  changeCinematic(persisted, { action: "cinematic-prepare", session: sessionId, id: initial.id, playbackId }, 1000);
  const stage = stageOf(persisted, true);
  assert.equal(stage.cinematic?.status, "loading");
  assert.equal(stage.cinematic?.videoAssetId, videoAssetId);
  assert.doesNotMatch(JSON.stringify(stage), /particular|pauseMarkers|narration|nextSceneId|thumbnailAssetId/);
  assert.throws(() => changeCinematic(persisted, { action: "cinematic-remove", id: initial.id }), /reprodução/);
  changeCinematic(persisted, command("stop", 0));
  assert.equal(stageOf(persisted, true).cinematic, undefined);
  changeCampaign(persisted, { action: "campaign-copy", id: persisted.campaignId!, newId: crypto.randomUUID() });
  assert.equal(persisted.campaigns?.[0].cinematics?.[0].id, initial.id);
});

test("distribui frases em milissegundos e mantém intervalos manuais", () => {
  const cues = distributeNarration("Primeira frase. Uma segunda frase maior!\nTerceira frase?", 59_000, "pt-BR");
  assert.equal(cues.length, 3);
  assert.equal(cues[0].startMs, 0);
  assert.equal(cues[2].endMs, 59_000);
  assert.ok(cues[1].endMs - cues[1].startMs > cues[0].endMs);
  assert.ok(validNarration(cues, 59_000));
  assert.equal(cueAt([cue], 999), -1);
  assert.equal(cueAt([cue], 1000), 0);
  assert.equal(cueAt([cue], 2000), -1);
  assert.equal(cinematicSchema.safeParse({ ...initial, narration: [cue, { ...cue, id: crypto.randomUUID() }] }).success, false);
});

test("relógio, revisão, pausa, retomada e seek compartilham a mesma posição entre clientes", () => {
  const prepare = publicCinematic(initial, playbackId, 1000);
  const playing = controlCinematic(prepare, command("start", 0), 2000)!;
  assert.equal(cinematicPosition(playing, 2200), 0);
  assert.equal(cinematicPosition(playing, 4550), 2000);
  const delayed = { ...playing, musicStartMs: 2500 };
  assert.equal(cinematicMusicElapsed(delayed, 4550), -500);
  assert.equal(cinematicMusicPosition(delayed, 5050), initial.musicOffsetMs);
  const client = sampleClock(undefined, 4530, 4000, 4040)!;
  assert.equal(cinematicPosition(playing, 4040 + client.offset), 2000);
  const paused = controlCinematic(playing, { ...command("pause", 1, 2000), holdMusic: false }, 4550)!;
  assert.equal(cinematicPosition(paused, 7200), 2000);
  assert.equal(cinematicMusicPosition(paused, 7200), 4950);
  const resumed = controlCinematic(paused, command("resume", 2), 7200)!;
  assert.equal(cinematicMusicPosition(resumed, 7750), 4950);
  const seek = controlCinematic(resumed, command("seek", 3, 38_000), 8100)!;
  assert.equal(cinematicMusicPosition(seek, 8650), 38_300);
  assert.throws(() => controlCinematic(seek, command("stop", 3), 9400), /mudou/);
  assert.equal(dramaticPause([pause], 58_000, 59_000, new Set())?.id, pause.id);
  assert.equal(dramaticPause([pause], 58_000, 59_000, new Set([pause.id])), undefined);
});

test("o encerramento restaura o palco, mantém o último frame ou seleciona a cena configurada", () => {
  for (const behavior of ["return", "freeze", "nextScene"] as const) {
    const studio = newStudio();
    const previous = studio.active;
    const nextSceneId = studio.overlays.find(o => o.id !== previous)!.id;
    studio.session = { id: sessionId, startedAt: 1, slots: {}, spectator: null, requests: [], capture: null };
    changeCinematic(studio, { action: "cinematic-save", cinematic: { ...initial, endBehavior: behavior, nextSceneId } });
    changeCinematic(studio, { action: "cinematic-prepare", session: sessionId, id: initial.id, playbackId }, 1000);
    changeCinematic(studio, command("start", 0), 1500);
    changeCinematic(studio, command("ended", 1), 62_000);
    assert.equal(studio.active, behavior === "nextScene" ? nextSceneId : previous);
    assert.equal(studio.session.cinematic?.playback.status, behavior === "return" ? undefined : "ended");
    if (behavior === "nextScene") {
      assert.ok(studio.session.cinematic?.playback.exit);
      changeCinematic(studio, command("stop", 2));
      assert.equal(studio.session.cinematic, undefined);
    }
    if (behavior === "freeze") assert.equal(studio.session.cinematic?.playback.positionMs, 59_000);
  }
});

test("validação de contêiner aceita MP4 e WebM e rejeita HTML e EBML de outro formato", () => {
  const mp4 = Buffer.from([0, 0, 0, 24, 102, 116, 121, 112, 105, 115, 111, 109, 0, 0, 0, 0]);
  const webm = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x9f, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0, 0, 0, 0]);
  assert.equal(validVideoHeader(mp4, "mp4"), true);
  assert.equal(validVideoHeader(webm, "webm"), true);
  assert.equal(validVideoHeader(mp4, "webm"), false);
  assert.equal(validVideoHeader(Buffer.from("<html>not a video</html>"), "mp4"), false);
});
