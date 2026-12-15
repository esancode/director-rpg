"use client";

import { Redo2, Undo2 } from "lucide-react";
import { useRef, useState, type PointerEvent } from "react";
import type { Cinematic, NarrationCue } from "@/lib/cinematics";
import { cinematicTime } from "./cinematic-player";
import { useTranslation } from "./language";

export function CinematicTimeline({ item, time, selection, select, seek, commit, undo, redo }: {
  item: Cinematic; time: number; selection?: string; select: (id: string) => void; seek: (time: number) => void;
  commit: (cue: NarrationCue) => void; undo?: () => void; redo?: () => void;
}) {
  const t = useTranslation();
  const [zoom, setZoom] = useState(1);
  const [snap, setSnap] = useState(true);
  const [ghost, setGhost] = useState<NarrationCue>();
  const lane = useRef<HTMLDivElement>(null);
  const drag = useRef<{ cue: NarrationCue; value: NarrationCue; x: number; mode: "move" | "start" | "end"; moved: boolean }>(null);
  const duration = Math.max(1, item.durationMs);
  const percent = (ms: number) => (ms * 100 / duration) + "%";
  const marks = Array.from({ length: 9 }, (_, i) => i * duration / 8);
  function begin(e: PointerEvent<HTMLElement>, cue: NarrationCue, mode: "move" | "start" | "end") {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { cue, value: cue, x: e.clientX, mode, moved: false };
    select(cue.id);
  }
  function move(e: PointerEvent<HTMLElement>) {
    const d = drag.current;
    if (!d || !lane.current) return;
    const delta = Math.round((e.clientX - d.x) * duration / lane.current.getBoundingClientRect().width);
    if (!d.moved && Math.abs(e.clientX - d.x) < 3) return;
    d.moved = true;
    const index = item.narration.findIndex(cue => cue.id === d.cue.id);
    const min = item.narration[index - 1]?.endMs ?? 0;
    const max = item.narration[index + 1]?.startMs ?? duration;
    const span = d.cue.endMs - d.cue.startMs;
    const adjust = (value: number, low: number, high: number) => {
      const nearest = [low, high, time].reduce((a, b) => Math.abs(value - b) < Math.abs(value - a) ? b : a, low);
      const target = snap && Math.abs(value - nearest) < duration * .009 / zoom ? nearest : value;
      return Math.max(low, Math.min(high, target));
    };
    const startMs = d.mode === "end" ? d.cue.startMs : adjust(d.cue.startMs + delta, min, d.mode === "start" ? d.cue.endMs - 1 : max - span);
    const endMs = d.mode === "move" ? startMs + span : d.mode === "end" ? adjust(d.cue.endMs + delta, startMs + 1, max) : d.cue.endMs;
    d.value = { ...d.cue, startMs, endMs };
    setGhost(d.value);
  }
  function finish() {
    const d = drag.current;
    if (d?.moved) commit(d.value);
    else if (d) seek(d.cue.startMs);
    drag.current = null;
    setGhost(undefined);
  }
  function locate(e: PointerEvent<HTMLElement>) {
    const rect = lane.current?.getBoundingClientRect();
    if (rect) seek(Math.round(Math.max(0, Math.min(1, (e.clientX - rect.x) / rect.width)) * duration));
  }
  return <section className="cinema-timeline">
    <div className="cinema-tools">
      <h2>Timeline</h2>
      <button className="icon-btn" title={t("Desfazer")} aria-label={t("Desfazer")} disabled={!undo} onClick={undo}><Undo2 /></button>
      <button className="icon-btn" title={t("Refazer")} aria-label={t("Refazer")} disabled={!redo} onClick={redo}><Redo2 /></button>
      <label className="cinema-check"><input type="checkbox" checked={snap} onChange={e => setSnap(e.target.checked)} />Snap</label>
      <label className="cinema-check">Zoom <input type="range" min={1} max={6} step={.5} value={zoom} onChange={e => setZoom(+e.target.value)} /></label>
    </div>
    <div className="cinema-tracks">
      <div className="cinema-track-names"><span /><span>{t("Vídeo")}</span><span>{t("Narração")}</span><span>{t("Música")}</span><span>{t("Pausas")}</span></div>
      <div className="cinema-track-scroll">
        <div ref={lane} className="cinema-track-body" style={{ width: zoom * 100 + "%" }}>
          <div className="cinema-ruler" onPointerDown={locate}>{marks.map(ms => <span key={ms} style={{ left: percent(ms) }}>{cinematicTime(ms)}</span>)}</div>
          <div className="cinema-lane" onPointerDown={locate}><span className="cinema-video-bar" /></div>
          <div className="cinema-lane" onPointerDown={locate}>
            {item.narration.map(original => {
              const cue = original.id === ghost?.id ? ghost : original;
              return <div key={cue.id} className={"cinema-cue-block" + (cue.id === selection ? " selected" : "")}
                style={{ left: percent(cue.startMs), width: percent(cue.endMs - cue.startMs) }}
                onPointerDown={e => begin(e, cue, "move")} onPointerMove={move} onPointerUp={finish}
                onPointerCancel={() => { drag.current = null; setGhost(undefined); }}>
                <button className="cinema-cue-label" onKeyDown={e => {
                  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(cue.id); seek(cue.startMs); }
                }} title={cue.text}>{cue.text}</button>
                <span className="cinema-handle start" onPointerDown={e => begin(e, cue, "start")} />
                <span className="cinema-handle end" onPointerDown={e => begin(e, cue, "end")} />
              </div>;
            })}
          </div>
          <div className="cinema-lane" onPointerDown={locate}>{item.musicAssetId &&
            <span className="cinema-music-bar" style={{ left: percent(Math.min(duration, item.musicStartMs ?? 0)) }} />}</div>
          <div className="cinema-lane" onPointerDown={locate}>{item.pauseMarkers.map(marker => <button key={marker.id}
            style={{ left: percent(marker.timeMs) }} className="cinema-pause-marker" title={cinematicTime(marker.timeMs)}
            aria-label={t("Pausa em {time}", { time: cinematicTime(marker.timeMs) })}
            onPointerDown={e => e.stopPropagation()} onClick={() => seek(marker.timeMs)} />)}</div>
          <div className="cinema-playhead" style={{ left: percent(time) }} />
        </div>
      </div>
    </div>
  </section>;
}
