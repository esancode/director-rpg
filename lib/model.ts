import { z } from "zod";
import type { MusicLibrary } from "./music-model";
import { publicHttps } from "./policy.ts";
import type { Cinematic, PublicCinematicPlayback, SessionCinematic } from "./cinematics.ts";
import type { PublicWaiting, SessionWaiting, WaitingScreen } from "./intermission.ts";

export const id = () => globalThis.crypto.randomUUID();
export const kindNames = { camera: "Câmera", tabletop: "Tabletop", image: "Imagem", text: "Texto" } as const;
export type Kind = keyof typeof kindNames;
export type Rect = { x: number; y: number; w: number; h: number };
export type OverlayImagePosition = "background" | "frame";
const unit = z.number().min(0).max(1);
export const imageAsset = z.string().regex(/^[a-f0-9-]{36}\.(png|jpg|webp)$/);
const asset = imageAsset;
export const transitionSchema = z.object({
  mode: z.enum(["dissolve", "fade", "cut"]), duration: z.number().int().min(0).max(3000),
});
export type Transition = z.infer<typeof transitionSchema>;
export const defaultTransition: Transition = { mode: "dissolve", duration: 800 };
export const layerSchema = z.object({
  id: z.uuid(), kind: z.enum(["camera", "tabletop", "image", "text"]),
  name: z.string().max(100), x: unit, y: unit, w: unit, h: unit,
  opacity: unit, visible: z.boolean(), locked: z.boolean(),
  slot: z.uuid().or(z.enum(["", "host"])).optional(),
  image: asset.optional(), fallback: asset.optional(),
  template: z.literal("ritual").optional(),
  fit: z.enum(["cover", "contain"]).optional(), mirror: z.boolean().optional(),
  radius: z.number().min(0).max(50).optional(),
  focusX: unit.optional(), focusY: unit.optional(), cameraZoom: z.number().min(1).max(3).optional(), cameraFrame: z.boolean().optional(),
  text: z.string().max(1000).optional(), size: z.number().min(0.5).max(30).optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  align: z.enum(["left", "center", "right"]).optional(), bold: z.boolean().optional(),
  serif: z.boolean().optional(),
  url: z.string().max(4096).refine(url => url === "" || !!publicHttps(url)).optional(),
  tabletopMode: z.enum(["embed", "capture"]).optional(),
  tabletopCover: asset.optional(), tabletopTemplate: z.literal("ritual").optional(),
}).refine(l => l.w >= 0.01 && l.h >= 0.01 && l.x + l.w <= 1.00001 && l.y + l.h <= 1.00001, "Área inválida");

export const overlaySchema = z.object({
  id: z.uuid(), name: z.string().trim().min(1).max(100),
  width: z.number().int().min(1).max(30000), height: z.number().int().min(1).max(30000),
  layers: z.array(layerSchema).max(150),
  mainImageId: z.uuid().optional(),
  imagePosition: z.enum(["background", "frame"]).optional(),
  sceneMusic: z.uuid().optional(), sceneTransition: transitionSchema.optional(),
});
export type Layer = z.infer<typeof layerSchema>;
export type Overlay = z.infer<typeof overlaySchema>;
export type Slot = { id: string; name: string };
export type Application = {
  id: string; slot: string; name: string; state: "pending" | "approved" | "denied"; secret: string;
  cameraMirrored?: boolean;
};
export type Session = {
  id: string; startedAt: number; slots: Record<string, string>; spectator: string | null;
  requests: Application[]; capture: string | null;
  hostCameraMirrored?: boolean;
  tabletopHidden?: boolean;
  inviteExpiry?: Record<string, number>;
  spectatorSeats?: Record<string, number>;
  cinematic?: SessionCinematic;
  waiting?: SessionWaiting;
};
export type CampaignData = {
  campaign: string; overlays: Overlay[]; active: string | null; slots: Slot[];
  music?: MusicLibrary;
  description?: string; emblem?: string; transition?: Transition;
  cinematics?: Cinematic[];
  waitingScreen?: WaitingScreen;
};
export type Campaign = CampaignData & { id: string };
export type VisualTransition = Transition & { from: Overlay; to: string; startsAt: number };
export type Studio = CampaignData & {
  session: Session | null;
  campaignId?: string; campaigns?: Campaign[]; modelSeeded?: boolean;
  visualTransition?: VisualTransition;
};
export type PublicStage = {
  overlay: Overlay | null; participants: Record<string, string>; capture: string | null;
  cameraMirrors?: Record<string, boolean>;
  tabletopHidden?: boolean; visualTransition?: VisualTransition;
  cinematic?: PublicCinematicPlayback;
  waiting?: PublicWaiting;
};

export function makeLayer(kind: Kind, rect: Rect, slot?: string): Layer {
  return {
    ...rect, id: id(), kind, name: kindNames[kind], locked: false, visible: true, opacity: 1,
    ...(kind === "camera" ? { slot, fit: "cover" as const, focusX: .5, focusY: .5, radius: 0 } : {}),
    ...(kind === "image" ? { fit: "contain" as const } : {}),
    ...(kind === "text" ? { text: "Novo texto", color: "#ffffff", size: 4, align: "center" as const } : {}),
    ...(kind === "tabletop" ? { tabletopMode: "embed" as const } : {}),
  };
}

const unchangedName = (text: string) => text;

export function newStudio(t = unchangedName): Studio {
  const slots = ["Câmera 1", "Câmera 2", "Câmera 3", "Câmera 4"].map(name => ({ id: id(), name: t(name) }));
  const overlay: Overlay = { id: id(), name: t("O Outro Lado — Principal"), width: 1920, height: 1080, layers: [
    { ...makeLayer("image", {x: 0, y: 0, w: 1, h: 1}), template: "ritual", name: t("Fundo ritual"), locked: true },
    ...slots.map((slot, i) => ({
      ...makeLayer("camera", {x: i % 2 ? .665 : .035, y: i > 1 ? .535 : .055, w: .30, h: .41}, slot.id),
      name: slot.name,
    })),
    { ...makeLayer("text", {x: .35, y: .30, w: .30, h: .40}), name: t("Título da campanha"), text: "O OUTRO\nLADO", serif: true, size: 5.4, color: "#e8decf" },
  ] };
  return prepareStudio({ campaign: "O Outro Lado", overlays: [overlay], slots, active: overlay.id, session: null }, t);
}

export const defaultCampaignId = "4a810a50-5a00-45ec-82a2-000000000000";
const modelId = (number: number) => "4a810a50-5a00-45ec-82a2-" + String(number).padStart(12, "0");

// Stable IDs make a legacy read safe to repeat until the next regular save.
export function prepareStudio(studio: Studio, t = unchangedName): Studio {
  if (studio.modelSeeded) return studio;
  function layer(number: number, kind: Kind, rect: Rect): Layer {
    return { ...makeLayer(kind, rect), id: modelId(number) };
  }
  const background = layer(20, "image", { x: 0, y: 0, w: 1, h: 1 });
  const title = { ...layer(21, "text", { x: .10, y: .84, w: .8, h: .10 }),
    name: t("Título da campanha"), text: "O OUTRO LADO", serif: true, size: 4, color: "#e8decf" };
  const protagonist: Overlay = { id: modelId(1), name: t("O Outro Lado — Protagonista"), width: 1920, height: 1080, layers: [
    { ...background, name: t("Fundo ritual"), template: "ritual", locked: true },
    { ...layer(22, "camera", { x: .12, y: .075, w: .76, h: .72 }), name: t("Câmera em destaque"), slot: studio.slots[0]?.id, radius: 1, cameraFrame: true },
    { ...layer(23, "image", { x: .74, y: .53, w: .22, h: .26 }), name: t("Arte do personagem"), visible: false },
    title,
  ] };
  const investigation: Overlay = { id: modelId(2), name: t("O Outro Lado — Investigação"), width: 1920, height: 1080, layers: [
    { ...background, id: modelId(30), name: t("Fundo ritual"), template: "ritual", locked: true },
    { ...layer(32, "tabletop", { x: .032, y: .06, w: .73, h: .87 }), name: t("Mapa da investigação"),
      tabletopMode: "capture", tabletopTemplate: "ritual", radius: 1 },
    ...studio.slots.slice(0, 4).map((slot, i) => ({
      ...layer(33 + i, "camera", { x: .786, y: .04 + i * .208, w: .18, h: .179 }),
      slot: slot.id, name: slot.name, radius: 2, cameraFrame: true,
    })),
    { ...title, id: modelId(31), x: .775, y: .875, w: .20, size: 2.5 },
  ] };
  const models = [protagonist, investigation].filter(model => studio.overlays.every(overlay => overlay.id !== model.id));
  return { ...studio, campaignId: studio.campaignId ?? defaultCampaignId, modelSeeded: true, overlays: [...studio.overlays, ...models] };
}

export function activeCampaign(studio: Studio): Campaign {
  const { campaign, overlays, active, slots, music, description, emblem, transition, cinematics, waitingScreen } = studio;
  return { id: studio.campaignId ?? defaultCampaignId, campaign, overlays, active, slots, music, description, emblem, transition, cinematics, waitingScreen };
}

export function campaignList(studio: Studio) {
  return [activeCampaign(studio), ...studio.campaigns ?? []];
}

export function activeVisualTransition(studio: Studio, now = Date.now()) {
  const transition = studio.visualTransition;
  return transition?.to === studio.active && transition.startsAt + transition.duration + 2000 >= now ? transition : undefined;
}

export function activateOverlay(studio: Studio, next: string, transition = studio.transition ?? defaultTransition, now = Date.now()) {
  if (!studio.overlays.some(overlay => overlay.id === next)) throw new Error("Overlay indisponível.");
  if (studio.active === next) return;
  const from = studio.overlays.find(overlay => overlay.id === studio.active);
  studio.active = next;
  studio.visualTransition = from && transition.mode !== "cut" && transition.duration
    ? { ...transition, from, to: next, startsAt: now + (studio.session ? 220 : 0) }
    : undefined;
}

export function stageOf(studio: Studio, audience = false): PublicStage {
  const approved = studio.session?.requests.filter(r => r.state === "approved") ?? [];
  const cameraMirrors: Record<string, boolean> = {};
  if (studio.session?.hostCameraMirrored !== undefined) cameraMirrors.host = studio.session.hostCameraMirrored;
  for (const player of approved) {
    if (player.cameraMirrored !== undefined) cameraMirrors[player.id] = player.cameraMirrored;
  }
  const tabletopHidden = studio.session?.tabletopHidden ?? false;
  const sanitize = (overlay: Overlay) => audience
    ? { ...overlay, layers: overlay.layers.map(layer => layer.kind === "tabletop" && (tabletopHidden || !layer.visible || layer.tabletopMode === "capture") ? { ...layer, url: undefined } : layer) }
    : overlay;
  const overlay = studio.overlays.find(o => o.id === studio.active);
  const visualTransition = activeVisualTransition(studio);
  return {
    overlay: overlay ? sanitize(overlay) : null,
    capture: audience && tabletopHidden ? null : studio.session?.capture ?? null,
    tabletopHidden,
    visualTransition: visualTransition ? { ...visualTransition, from: sanitize(visualTransition.from) } : undefined,
    participants: Object.fromEntries(approved.map(r => [r.slot, r.id])),
    cameraMirrors,
    cinematic: studio.session?.cinematic?.playback,
  };
}

export function cinematicBackdrop(stage: PublicStage, playback: PublicCinematicPlayback): PublicStage | undefined {
  if (!stage.overlay || (playback.hideOverlay && playback.hideCameras)) return undefined;
  return { ...stage, capture: null, visualTransition: undefined, tabletopHidden: true, overlay: {
    ...stage.overlay,
    layers: stage.overlay.layers.filter(layer => layer.kind !== "tabletop" &&
      (layer.kind === "camera" ? !playback.hideCameras : !playback.hideOverlay)),
  } };
}

export function ownCameraMirrored(stage: PublicStage, identity: string): boolean {
  const layer = stage.overlay?.layers.find(l => l.kind === "camera" && l.visible &&
    l.slot && stage.participants[l.slot] === identity);
  return stage.cameraMirrors?.[identity] ?? layer?.mirror ?? false;
}

export function assetNames(overlay: Overlay | null) {
  return new Set(overlay?.layers.flatMap(l => [l.image, l.fallback, l.tabletopCover].filter((s): s is string => !!s)) ?? []);
}

export function moveLayer<T extends { id: string }>(layers: T[], from: string, to: string) {
  const start = layers.findIndex(l => l.id === from);
  const end = layers.findIndex(l => l.id === to);
  if (start < 0 || end < 0 || start === end) return layers;
  const result = layers.slice();
  result.splice(end, 0, ...result.splice(start, 1));
  return result;
}

export function mainImageOf(overlay: Overlay) {
  const images = overlay.layers.filter(layer => layer.kind === "image");
  return images.find(layer => layer.id === overlay.mainImageId)
    ?? images.find(layer => layer.template || layer.name === "Imagem do overlay")
    ?? images.find(layer => layer.x === 0 && layer.y === 0 && layer.w === 1 && layer.h === 1)
    ?? images[0];
}

export function overlayImagePosition(overlay: Overlay): OverlayImagePosition | "custom" {
  const main = mainImageOf(overlay);
  const index = overlay.layers.findIndex(layer => layer.id === main?.id);
  if (index < 0 || !overlay.layers.some(layer => layer.kind === "camera")) return overlay.imagePosition ?? "background";
  if (overlay.layers.slice(index + 1).every(layer => layer.kind !== "camera")) return "frame";
  if (overlay.layers.slice(0, index).every(layer => layer.kind !== "camera")) return "background";
  return "custom";
}

export function positionOverlayImage(overlay: Overlay, position: OverlayImagePosition, imageId = mainImageOf(overlay)?.id): Overlay {
  const image = overlay.layers.find(layer => layer.id === imageId && layer.kind === "image");
  if (!image) return overlay;
  const layers = overlay.layers.filter(layer => layer.id !== image.id);
  const lastCamera = layers.findLastIndex(layer => layer.kind === "camera");
  const index = position === "background" ? 0 : lastCamera >= 0 ? lastCamera + 1 : overlay.layers.indexOf(image);
  layers.splice(index, 0, image);
  return { ...overlay, layers, mainImageId: image.id, imagePosition: position };
}

export function appendOverlayLayer(overlay: Overlay, layer: Layer): Overlay {
  const main = mainImageOf(overlay);
  const position = overlayImagePosition(overlay);
  const index = layer.kind === "camera" && main && (position === "frame" || (position === "custom" && overlay.imagePosition === "frame"))
    ? overlay.layers.indexOf(main) : overlay.layers.length;
  return { ...overlay, layers: [...overlay.layers.slice(0, index), layer, ...overlay.layers.slice(index)] };
}

export function fittedImagePoint(x: number, y: number, boxWidth: number, boxHeight: number, imageRatio: number, fit: "cover" | "contain" = "contain") {
  const fitWidth = (boxWidth / boxHeight > imageRatio) === (fit === "cover");
  const width = fitWidth ? boxWidth : boxHeight * imageRatio;
  const height = fitWidth ? boxWidth / imageRatio : boxHeight;
  const u = (x + (width - boxWidth) / 2) / width;
  const v = (y + (height - boxHeight) / 2) / height;
  return u >= 0 && u < 1 && v >= 0 && v < 1 ? { u, v } : null;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
export function constrain(rect: Rect, move = false): Rect {
  const x = clamp(rect.x, 0, move ? 1 - rect.w : .99);
  const y = clamp(rect.y, 0, move ? 1 - rect.h : .99);
  return { x, y, w: clamp(rect.w, .01, 1 - x), h: clamp(rect.h, .01, 1 - y) };
}

export function snap(rect: Rect, others: Layer[], thresholdX: number, thresholdY: number, enabled: boolean) {
  const visible = others.filter(l => l.visible);
  function axis(start: number, size: number, guides: number[], threshold: number) {
    let delta = Infinity;
    let guide: number | undefined;
    for (const target of guides) {
      for (const point of [start, start + size / 2, start + size]) {
        const gap = target - point;
        if (Math.abs(gap) < Math.abs(delta) && Math.abs(gap) <= threshold) {
          delta = gap;
          guide = target;
        }
      }
    }
    return { start: start + (enabled && guide !== undefined ? delta : 0), guide };
  }
  const x = axis(rect.x, rect.w, [0, .5, 1, ...visible.flatMap(l => [l.x, l.x + l.w / 2, l.x + l.w])], thresholdX);
  const y = axis(rect.y, rect.h, [0, .5, 1, ...visible.flatMap(l => [l.y, l.y + l.h / 2, l.y + l.h])], thresholdY);
  return { rect: constrain({ ...rect, x: x.start, y: y.start }, true), x: x.guide, y: y.guide };
}
