import assert from "node:assert/strict";
import test from "node:test";
import { activateOverlay, appendOverlayLayer, assetNames, constrain, defaultTransition, fittedImagePoint, id, mainImageOf, makeLayer, moveLayer, newStudio, overlayImagePosition, overlaySchema, positionOverlayImage, prepareStudio, snap, stageOf } from "../lib/model.ts";
import { changeCampaign, usesMusicAsset } from "../lib/campaigns.ts";

test("o modelo inicial e os vínculos com o mestre são válidos", () => {
  const studio = newStudio();
  const initial = studio.overlays[0];
  assert.equal(initial.layers.filter(l => l.kind === "camera").length, 4);
  assert(overlaySchema.safeParse(initial).success);
  initial.layers.push(makeLayer("camera", { x: 0, y: 0, w: .25, h: .25 }, "host"));
  assert(overlaySchema.safeParse(initial).success);
});

test("a composição pública preserva IDs e exclui dados de convites", () => {
  const studio = newStudio();
  const [first, second] = studio.slots;
  const approved = id();
  studio.session = {
    id: id(), startedAt: Date.now(), slots: { [first.id]: "invite-one" }, spectator: "spectator-invite", capture: null,
    requests: [
      { id: approved, slot: first.id, name: "A", secret: "private-one", state: "approved" },
      { id: id(), slot: second.id, name: "B", secret: "private-two", state: "pending" },
    ],
  };
  const stage = stageOf(studio);
  assert.deepEqual(stage.participants, { [first.id]: approved });
  assert.doesNotMatch(JSON.stringify(stage), /private-|invite/i);
  assert.equal(stage.overlay?.id, studio.active);
});

test("encaixe e movimento respeitam a posição normalizada", () => {
  const rect = { x: .299, y: .301, w: .2, h: .2 };
  const aligned = snap(rect, [], .01, .01, true);
  assert.equal(aligned.x, .5);
  assert.equal(aligned.y, .5);
  assert(Math.abs(aligned.rect.x - .3) < .00001);
  assert(Math.abs(aligned.rect.y - .3) < .00001);
  assert.deepEqual(snap(rect, [], .01, .01, false).rect, rect);
  assert.deepEqual(constrain({ x: 1.2, y: -.2, w: .25, h: .5 }, true), { x: .75, y: 0, w: .25, h: .5 });
});

test("reordenar camadas mantém a lista original e referências dos arquivos", () => {
  const [first, second, third] = newStudio().overlays[0].layers;
  const layers = [first, second, third];
  assert.deepEqual(moveLayer(layers, first.id, third.id), [second, third, first]);
  assert.equal(layers[0], first);
  assert.equal(moveLayer(layers, "missing", third.id), layers);
  const overlay = newStudio().overlays[0];
  const image = id() + ".png";
  overlay.layers[0].image = image;
  overlay.layers[1].fallback = image;
  assert.deepEqual([...assetNames(overlay)], [image]);
});

test("molduras ficam acima das câmeras e abaixo das artes adicionadas", () => {
  const studio = newStudio();
  const overlay = studio.overlays[0];
  const image = mainImageOf(overlay)!;
  const legacyOrder = overlay.layers.map(layer => layer.id);
  assert.equal(overlayImagePosition(overlay), "background");
  let framed = positionOverlayImage({ ...overlay, layers: [image] }, "frame");
  const cameras = overlay.layers.filter(layer => layer.kind === "camera");
  for (const camera of cameras) framed = appendOverlayLayer(framed, { ...camera, cameraZoom: 1.4 });
  const art = makeLayer("image", { x: .2, y: .3, w: .25, h: .25 });
  framed = appendOverlayLayer(framed, art);
  assert.equal(overlayImagePosition(framed), "frame");
  assert.deepEqual(framed.layers.map(layer => layer.id), [...cameras.map(layer => layer.id), image.id, art.id]);
  const saved = overlaySchema.parse(JSON.parse(JSON.stringify(framed)));
  assert.equal(saved.mainImageId, image.id);
  assert.equal(saved.layers[0].cameraZoom, 1.4);
  assert.deepEqual(positionOverlayImage(saved, "background").layers.map(layer => layer.id), [image.id, ...cameras.map(layer => layer.id), art.id]);
  assert.deepEqual(overlay.layers.map(layer => layer.id), legacyOrder);
});

test("trocar a composição ativa preserva participantes aprovados e a ordem de cada cena", () => {
  const studio = newStudio();
  const initial = studio.overlays[0];
  const alternate = { ...positionOverlayImage(initial, "frame"), id: id() };
  const participant = id();
  const slot = studio.slots[0].id;
  studio.overlays.push(alternate);
  studio.session = {
    id: id(), startedAt: Date.now(), capture: null, spectator: null, slots: { [slot]: "convite" },
    requests: [{ id: participant, slot, name: "Jogador", secret: "proof", state: "approved" }],
  };
  const before = stageOf(studio);
  studio.active = alternate.id;
  const after = stageOf(studio);
  assert.deepEqual(before.participants, after.participants);
  assert.deepEqual(after.overlay?.layers, alternate.layers);
  studio.active = initial.id;
  assert.deepEqual(stageOf(studio).overlay?.layers, initial.layers);
  assert.equal(studio.session.slots[slot], "convite");
});

test("o ponto de seleção segue a área visível da imagem ao conter ou preencher", () => {
  assert.equal(fittedImagePoint(10, 50, 200, 100, 1), null);
  assert.deepEqual(fittedImagePoint(100, 50, 200, 100, 1), { u: .5, v: .5 });
  assert.deepEqual(fittedImagePoint(0, 0, 200, 100, 1, "cover"), { u: 0, v: .25 });
  assert.equal(fittedImagePoint(50, 10, 100, 200, 1), null);
});

test("migração preserva a campanha existente e acrescenta modelos consistentes uma vez", () => {
  const initial = newStudio();
  const legacy = { ...initial, campaign: "Mesa existente", overlays: initial.overlays.slice(0, 1), modelSeeded: undefined, campaignId: undefined };
  legacy.overlays[0].name = "Personalizado";
  const first = prepareStudio(legacy);
  assert.deepEqual(first.overlays, prepareStudio(legacy).overlays);
  assert.equal(first.overlays.length, 3);
  assert.equal(first.overlays[0].name, "Personalizado");
  assert.equal(first.active, legacy.active);
  assert.equal(first.campaign, legacy.campaign);
  assert.equal(prepareStudio(first), first);
  for (const overlay of first.overlays) assert(overlaySchema.safeParse(overlay).success);
});

test("campanhas isolam os dados e preservam os arquivos reutilizados após duplicar", () => {
  const studio = newStudio();
  const original = studio.campaignId!;
  const copy = id();
  const blank = id();
  const asset = "a".repeat(64) + ".wav";
  const active = studio.active;
  studio.music = { tracks: [{ id: id(), name: "Trilha", asset, volume: .8, repeat: true, duration: 10, importedAt: 1000 }], lists: [], volume: .6, crossfade: 5 };
  studio.transition = { mode: "fade", duration: 1200 };
  studio.session = { id: id(), startedAt: 1000, slots: {}, spectator: "invite", requests: [], capture: id() };
  const room = studio.session.id;
  assert.throws(() => changeCampaign(studio, { action: "campaign-create", id: blank, values: { campaign: "Nova" }, confirmedSession: null }));
  assert.equal(studio.session.id, room);
  changeCampaign(studio, { action: "campaign-copy", id: original, newId: copy });
  assert.equal(changeCampaign(studio, { action: "campaign-create", id: blank, values: { campaign: "Nova" }, confirmedSession: room }), room);
  assert.equal(studio.session, null);
  assert.equal(studio.overlays.length, 0);
  assert.equal(Boolean(studio.music), false);
  assert.equal(studio.transition, undefined);
  assert(usesMusicAsset(studio, asset));
  changeCampaign(studio, { action: "campaign-select", id: copy, confirmedSession: null });
  assert.equal(studio.session, null);
  assert.equal(studio.active, active);
  studio.overlays[0].name = "Editar cópia";
  changeCampaign(studio, { action: "campaign-select", id: original, confirmedSession: null });
  assert.notEqual(studio.overlays[0].name, "Editar cópia");
  assert.equal(studio.music?.tracks[0].asset, asset);
});

test("transições reaproveitam a sessão e o tabletop oculto retira URLs inclusive do overlay anterior", () => {
  const studio = newStudio();
  const [initial, protagonist, investigation] = studio.overlays;
  const map = investigation.layers.find(layer => layer.kind === "tabletop")!;
  map.tabletopMode = "embed";
  map.url = "https://example.org/private-map";
  map.tabletopCover = id() + ".webp";
  const participant = id();
  const slot = studio.slots[0].id;
  studio.session = { id: id(), startedAt: Date.now(), capture: map.id, spectator: null, slots: { [slot]: "invite" },
    requests: [{ id: participant, name: "Jogador", state: "approved", secret: "private", slot }] };
  activateOverlay(studio, investigation.id);
  assert.equal(stageOf(studio, true).visualTransition?.from.id, initial.id);
  assert.equal(stageOf(studio, true).visualTransition?.duration, defaultTransition.duration);
  assert.equal(stageOf(studio, true).overlay?.layers.find(layer => layer.id === map.id)?.url, map.url);
  activateOverlay(studio, protagonist.id);
  studio.session.tabletopHidden = true;
  const state = stageOf(studio, true);
  assert.deepEqual(state.participants, { [slot]: participant });
  assert.equal(state.capture, null);
  assert.equal(studio.session.capture, map.id);
  assert(!JSON.stringify(state).includes("private-map"));
  assert(assetNames(state.visualTransition?.from ?? null).has(map.tabletopCover));
  activateOverlay(studio, initial.id, { mode: "cut", duration: 2000 });
  assert.equal(stageOf(studio, true).visualTransition, undefined);
});
