"use client";
/* eslint-disable @next/next/no-img-element -- overlay assets keep their original bytes, alpha and resolution */

import { CameraOff, ImageIcon } from "lucide-react";
import { Track, type Room } from "livekit-client";
import { useEffect, useEffectEvent, useState, type CSSProperties, type ComponentProps } from "react";
import type { AssetSource } from "@/lib/client";
import { assetNames, type Layer, type PublicStage } from "@/lib/model";
import { publicHttps } from "@/lib/policy";
import { TrackVideo, videoTrack } from "./media";
import { useTranslation } from "@/components/language";

export const layerPosition = (l: Layer): CSSProperties => ({
  left: l.x * 100 + "%", top: l.y * 100 + "%", width: l.w * 100 + "%", height: l.h * 100 + "%",
});
export function safeLink(value?: string) {
  return publicHttps(value);
}

export function Stage({ stage, room = null, assets, preview = false, localCapture }: {
  stage: PublicStage; room?: Room | null; assets: AssetSource; preview?: boolean; localCapture?: MediaStream | null;
}) {
  const t = useTranslation();
  const { overlay } = stage;
  if (!overlay) return <div className="stage stage-empty"><ImageIcon size={28} /><span>{t("Selecione um overlay")}</span></div>;
  return <div className="stage" style={{ aspectRatio: overlay.width + "/" + overlay.height, "--composition-ratio": overlay.width / overlay.height } as CSSProperties}>
    {overlay.layers.filter(l => l.visible).map(l => <div className="stage-layer" key={l.id} style={{ ...layerPosition(l), opacity: l.opacity }}>
      <LayerContent layer={l} stage={stage} room={room} assets={assets} preview={preview} localCapture={localCapture} />
    </div>)}
  </div>;
}

export function warmOverlay(overlay: PublicStage["overlay"], assets: AssetSource) {
  return Promise.allSettled([...assetNames(overlay)].map(name => {
    const image = new Image();
    image.src = assets(name);
    return image.decode();
  }));
}

export function LiveStage({ stage, assets, ...props }: ComponentProps<typeof Stage>) {
  const { overlay, visualTransition } = stage;
  const key = visualTransition ? visualTransition.to + ":" + visualTransition.startsAt : undefined;
  const [clock, setClock] = useState<{ key: string; delay: number } | null>(null);
  const startsAt = visualTransition?.startsAt;
  const duration = visualTransition?.duration;
  const prepare = useEffectEvent(() => warmOverlay(overlay, assets));
  useEffect(() => {
    if (!key || startsAt === undefined || !duration) return;
    let active = true;
    let end: number;
    let timeout: number;
    const ready = Promise.race([prepare(), new Promise<void>(resolve => { timeout = window.setTimeout(resolve, 850); })]);
    void ready.then(() => {
      if (!active) return;
      const delay = startsAt - Date.now();
      setClock({ key, delay });
      if (delay + duration > 0) end = window.setTimeout(() => setClock({ key, delay: -duration }), delay + duration);
    });
    return () => { active = false; window.clearTimeout(timeout); window.clearTimeout(end); };
  }, [key, startsAt, duration]);
  const delay = clock?.key === key ? clock?.delay : undefined;
  const animate = !!visualTransition && (delay === undefined || delay > -visualTransition.duration);
  const style = animate ? { "--switch-duration": visualTransition.duration + "ms", "--switch-delay": (delay ?? 0) + "ms" } as CSSProperties : undefined;
  return <div className="stage-switch" style={style}>
    {animate && <div key={visualTransition.from.id} aria-hidden="true" inert
      className={"stage-switch-layer old " + (delay === undefined ? "" : visualTransition.mode)}>
      <Stage {...props} assets={assets} stage={{ ...stage, overlay: visualTransition.from }} />
    </div>}
    <div key={overlay?.id ?? "empty"} className={"stage-switch-layer " + (animate ? "incoming " + (delay === undefined ? "waiting" : visualTransition.mode) : "")}>
      <Stage {...props} assets={assets} stage={stage} />
    </div>
  </div>;
}

function LayerContent({ layer: l, stage, room, assets, preview, localCapture }: {
  layer: Layer; stage: PublicStage; room: Room | null; assets: AssetSource; preview: boolean; localCapture?: MediaStream | null;
}) {
  if (l.kind === "image") {
    const src = l.image ? assets(l.image) : undefined;
    if (l.template) return <div className="ritual-art"><div className="ritual-mark" /></div>;
    return src ? <img src={src} alt="" draggable={false} style={{ objectFit: l.fit ?? "contain" }} /> : <span className="stage-placeholder"><ImageIcon /></span>;
  }
  if (l.kind === "text") {
    const align = l.align ?? "center";
    return <div className={"stage-text" + (l.serif ? " stage-title" : "")} style={{
      fontSize: (l.size ?? 4) + "cqw", color: l.color, textAlign: align,
      fontWeight: l.bold ? 700 : 400, justifyContent: align === "left" ? "flex-start" : align === "right" ? "flex-end" : "center",
    }}>{l.text}</div>;
  }
  if (l.kind === "camera") {
    const identity = l.slot ? stage.participants[l.slot] : undefined;
    const track = videoTrack(room, identity);
    const fallback = l.fallback ? assets(l.fallback) : undefined;
    const mirrored = (track && identity ? stage.cameraMirrors?.[identity] : undefined) ?? l.mirror;
    const position = `${(l.focusX ?? .5) * 100}% ${(l.focusY ?? .5) * 100}%`;
    const style: CSSProperties = {
      objectFit: l.fit ?? "cover",
      objectPosition: position,
      transformOrigin: position,
      transform: l.cameraZoom && l.cameraZoom !== 1 ? `scale(${l.cameraZoom})` : undefined,
    };
    return <div className={"camera-feed" + (track || fallback ? "" : " camera-empty") + (l.cameraFrame ? " camera-framed" : "")} style={{ borderRadius: (l.radius ?? 0) + "%" }}>
      {track || fallback
        ? <div className="camera-source" style={{ transform: mirrored ? "scaleX(-1)" : undefined }}>
          {track ? <TrackVideo track={track} style={style} /> : <img src={fallback} draggable={false} alt="" style={style} />}
        </div>
        : <span className="stage-placeholder"><CameraOff /><span>{l.name}</span></span>}
    </div>;
  }
  const visible = !stage.tabletopHidden && !preview;
  const capture = visible && l.tabletopMode === "capture" && stage.capture;
  const track = capture ? videoTrack(room, "host", Track.Source.ScreenShare) : undefined;
  const stream = capture ? localCapture ?? undefined : undefined;
  const url = visible && l.tabletopMode !== "capture" ? safeLink(l.url) : undefined;
  const cover = l.tabletopCover && assets(l.tabletopCover);
  const style: CSSProperties = { objectFit: l.fit ?? "cover", objectPosition: `${(l.focusX ?? .5) * 100}% ${(l.focusY ?? .5) * 100}%` };
  return <div className="tabletop-region" style={{ borderRadius: (l.radius ?? 0) + "%" }}>
    <div className={"tabletop-cover " + (stage.tabletopHidden ? "reveal" : "")}>
      {cover ? <img src={cover} alt="" draggable={false} style={style} />
        : <div className={"ritual-art " + (l.tabletopTemplate ? "" : "quiet")}><div className="ritual-mark" /></div>}
    </div>
    {(track || stream) && <TabletopVideo key={track?.sid ?? stream?.id} track={track} stream={stream} />}
    {url && <iframe className="tabletop-live reveal" src={url} title={l.name} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-pointer-lock allow-downloads" allow="fullscreen" referrerPolicy="no-referrer" />}
  </div>;
}

function TabletopVideo({ track, stream }: Pick<ComponentProps<typeof TrackVideo>, "track" | "stream">) {
  const [ready, setReady] = useState(false);
  return <div className={"tabletop-live " + (ready ? "reveal" : "waiting")}>
    <TrackVideo track={track} stream={stream} style={{ objectFit: "contain" }} onPlaying={() => setReady(true)} />
  </div>;
}
