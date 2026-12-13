import assert from "node:assert/strict";
import test from "node:test";
import { equalPower } from "../lib/music-engine.ts";
import { emptyMusic, musicTrackSchema, parseMusicLink, updateMusic } from "../lib/music-model.ts";

const track = (name: string, seed: string) => musicTrackSchema.parse({
  id: crypto.randomUUID(), name, asset: seed.repeat(64) + ".wav", duration: 12,
  importedAt: 1000, repeat: false, volume: .8,
});

test("curva equal-power conserva a potência durante uma troca", () => {
  for (let i = 0; i <= 100; i++) {
    const out = equalPower(1, 0, i / 100);
    const incoming = equalPower(0, 1, i / 100);
    assert(Math.abs(out * out + incoming * incoming - 1) < 1e-10);
  }
  assert.equal(equalPower(.4, .8, -1), .4);
  assert.equal(equalPower(.4, .8, 2), .8);
});

test("ducking local, ordenação, listas e duplicatas preservam a biblioteca", () => {
  const one = track("Floresta", "1");
  const two = track("Suspense", "2");
  const duplicate = { ...one, id: crypto.randomUUID(), name: "Duplicada" };
  let library = updateMusic(undefined, { action: "music-add", track: one });
  library = updateMusic(library, { action: "music-add", track: two });
  assert.equal(updateMusic(library, { action: "music-add", track: duplicate }), library);
  const listId = crypto.randomUUID();
  library = updateMusic(library, { action: "music-list", list: { id: listId, name: "Sessão", trackIds: [one.id, one.id, two.id, crypto.randomUUID()] } });
  library = updateMusic(library, { action: "music-move", id: two.id, direction: -1 });
  library = updateMusic(library, { action: "music-edit", id: two.id, values: { name: "Presságio", repeat: true, volume: .23 } });
  library = updateMusic(library, { action: "music-mix", values: { crossfade: 0 } });
  assert.deepEqual(library.tracks.map(item => item.name), ["Presságio", "Floresta"]);
  assert.equal(library.tracks[0].repeat, true);
  assert.equal(library.tracks[0].volume, .23);
  assert.equal(library.crossfade, 0);
  assert.equal(library.volume, emptyMusic.volume);
  assert.deepEqual(updateMusic(library, { action: "music-remove", id: one.id }).lists[0].trackIds, [two.id]);
});

test("normaliza links sem perder a URL de origem e deduplica versões do mesmo vídeo", () => {
  const video = "M7lc1UVf-VE";
  const watch = parseMusicLink("https://www.youtube.com/watch?v=" + video);
  const short = parseMusicLink(" https://youtu.be/" + video + "?si=share ");
  const music = parseMusicLink("https://music.youtube.com/watch?v=" + video);
  assert.equal(watch.kind, "youtube");
  assert.equal(short.kind, "youtube");
  assert.equal(music.kind, "youtube");
  if (watch.kind !== "youtube" || short.kind !== "youtube" || music.kind !== "youtube") return;
  assert.equal(short.url, "https://youtu.be/" + video + "?si=share");
  assert.equal(music.platform, "YouTube Music");
  assert.equal(music.videoId, watch.videoId);
  assert.throws(() => parseMusicLink("https://youtu.be/invalid"));
  assert.throws(() => parseMusicLink("https://cdn.googlevideo.com/test.mp3"));
  assert.throws(() => parseMusicLink("https://user@audio.example.com/test.mp3"));
  assert.deepEqual(parseMusicLink("https://audio.example.com/download?file=track#x"), {
    kind: "audio", url: "https://audio.example.com/download?file=track",
  });
  const reference = musicTrackSchema.parse({ ...track("Meu título", "3"), source: watch, asset: undefined, duration: null });
  const library = updateMusic(undefined, { action: "music-add", track: reference });
  assert.equal(updateMusic(library, { action: "music-add", track: { ...reference, source: short } }), library);
  assert.equal(updateMusic(library, { action: "music-add", track: { ...reference, id: crypto.randomUUID(), source: music } }), library);
  const attached = updateMusic(library, { action: "music-attach", id: reference.id, asset: "4".repeat(64) + ".wav", duration: 50 });
  assert.equal(attached.tracks[0].name, reference.name);
  assert.deepEqual(attached.tracks[0].source, watch);
  assert.equal(attached.tracks[0].duration, 50);
  const audioUrl = "https://audio.example.com/portal.ogg";
  const linked = updateMusic(library, { action: "music-attach", id: reference.id, asset: "5".repeat(64) + ".ogg", duration: 60, audioUrl });
  assert.deepEqual(linked.tracks[0].source, { ...watch, audioUrl });
  assert.throws(() => updateMusic(attached, { action: "music-attach", id: reference.id, asset: "4".repeat(64) + ".wav", duration: 40 }));
});
