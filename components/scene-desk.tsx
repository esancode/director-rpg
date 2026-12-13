"use client";

import { Clapperboard, ImageIcon, Monitor, MoreHorizontal, Plus, Settings } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { AssetSource } from "@/lib/client";
import { message } from "@/lib/client";
import { defaultTransition, type Overlay, type Transition } from "@/lib/model";
import type { MusicTrack } from "@/lib/music-model";
import { Modal } from "./modal";
import { Stage } from "./stage";
import { useTranslation } from "@/components/language";

type Action = "edit" | "duplicate" | "rename" | "delete";

export function SceneDesk({ overlays, active, onAir, assets, tracks, transition, onSelect, onOpenLibrary, onNew, onMove, onAction, onSave, onTransition }: {
  overlays: Overlay[]; active: string | null; onAir: boolean; assets: AssetSource; tracks: MusicTrack[]; transition: Transition;
  onSelect: (overlay: Overlay, full?: boolean) => void; onOpenLibrary: () => void; onNew: () => void;
  onMove: (from: string, to: string) => void; onAction: (action: Action, overlay: Overlay) => void;
  onSave: (overlay: Overlay) => Promise<void>; onTransition: (transition: Transition) => Promise<unknown>;
}) {
  const t = useTranslation();
  const [menu, setMenu] = useState<{ id: string; left: number; top: number; above: boolean }>();
  const [dialog, setDialog] = useState<"transition" | Overlay>();
  const [dragging, setDragging] = useState("");
  const anchor = useRef<HTMLDivElement>(null);
  const selected = overlays.find(item => item.id === menu?.id);
  const index = selected ? overlays.indexOf(selected) : -1;

  useEffect(() => {
    if (!menu) return;
    const close = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node) && !(event.target as Element).closest?.(".scene-menu-trigger")) setMenu(undefined);
    };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape") setMenu(undefined); };
    const scroll = () => setMenu(undefined);
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    window.addEventListener("scroll", scroll, true);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
      window.removeEventListener("scroll", scroll, true);
    };
  }, [menu]);

  function act(task: () => void) { setMenu(undefined); task(); }

  return <section className="panel scene-desk" aria-label={t("Cenas")}>
    <h2><Clapperboard />{t(" Cenas")}</h2>
    <div className="scene-strip">
      {overlays.map(overlay => <article key={overlay.id} className={"scene-tile " + (overlay.id === active ? "is-current" : "")}
        draggable onDragStart={event => {
          event.dataTransfer.effectAllowed = "move"; event.dataTransfer.setData("text/plain", overlay.id); setDragging(overlay.id);
        }} onDragEnd={() => setDragging("")} onDragOver={event => { if (dragging && dragging !== overlay.id) event.preventDefault(); }}
        onDrop={event => {
          event.preventDefault();
          if (dragging && dragging !== overlay.id) onMove(dragging, overlay.id);
          setDragging("");
        }}>
        <button type="button" className="scene-card" aria-pressed={overlay.id === active} title={t("Colocar {scene} no ar", { scene: overlay.name })}
          onClick={() => { if (overlay.id !== active) onSelect(overlay); }}>
          <Stage stage={{ overlay, participants: {}, capture: null }} assets={assets} preview />
          <span className="scene-caption">{overlay.name}</span>
          {overlay.id === active && <small className="scene-on-air">{onAir ? t("No ar") : t("Selecionado")}</small>}
          {overlay.layers.some(layer => layer.kind === "tabletop" && layer.visible) && <Monitor className="scene-tabletop" size={14} aria-label={t("Tem tabletop")} />}
        </button>
        <button type="button" className="icon-btn scene-menu-trigger" aria-label={t("Ações de ") + overlay.name} aria-expanded={menu?.id === overlay.id}
          onClick={event => {
            const rect = event.currentTarget.getBoundingClientRect();
            const above = window.innerHeight - rect.bottom < 270;
            setMenu(menu?.id === overlay.id ? undefined : { id: overlay.id, left: Math.min(rect.left, window.innerWidth - 198),
              top: above ? rect.top : rect.bottom + 3, above });
          }}><MoreHorizontal /></button>
      </article>)}
      <button className="btn scene-new" onClick={onNew}><Plus />{t(" Novo overlay")}</button>
    </div>
    <div className="scene-controls">
      <button className="icon-btn" title={t("Transição entre overlays")} onClick={() => setDialog("transition")}><Settings /></button>
      <button className="btn" onClick={onOpenLibrary}><ImageIcon />{t(" Biblioteca")}</button>
    </div>
    {menu && selected && <div className={"panel scene-menu " + (menu.above ? "above" : "")} ref={anchor}
      style={{ top: menu.top, left: menu.left }} aria-label={t("Ações de ") + selected.name}>
      <button className="btn" onClick={() => act(() => onSelect(selected, true))}>{t("Ativar cena completa")}</button>
      <button className="btn" onClick={() => act(() => setDialog(selected))}>{t("Música e transição")}</button>
      <button className="btn" onClick={() => act(() => onAction("edit", selected))}>{t("Editar posições")}</button>
      <button className="btn" onClick={() => act(() => onAction("duplicate", selected))}>{t("Duplicar")}</button>
      <button className="btn" onClick={() => act(() => onAction("rename", selected))}>{t("Renomear")}</button>
      <div className="scene-reorder">
        <button className="btn" disabled={index <= 0} onClick={() => act(() => onMove(selected.id, overlays[index - 1].id))}>{t("Mover ←")}</button>
        <button className="btn" disabled={index >= overlays.length - 1} onClick={() => act(() => onMove(selected.id, overlays[index + 1].id))}>{t("Mover →")}</button>
      </div>
      <button className="btn danger-text" onClick={() => act(() => onAction("delete", selected))}>{t("Excluir overlay")}</button>
    </div>}
    {dialog && <TransitionForm overlay={dialog === "transition" ? undefined : dialog} tracks={tracks} transition={transition}
      onClose={() => setDialog(undefined)} onSave={async (value, music) => {
        if (dialog === "transition") await onTransition(value ?? defaultTransition);
        else await onSave({ ...dialog, sceneMusic: music, sceneTransition: value });
      }} />}
  </section>;
}

function TransitionForm({ overlay, tracks, transition, onClose, onSave }: {
  overlay?: Overlay; tracks: MusicTrack[]; transition: Transition; onClose: () => void;
  onSave: (value?: Transition, music?: string) => Promise<void>;
}) {
  const t = useTranslation();
  const initial = overlay ? overlay.sceneTransition ?? transition : transition;
  const [mode, setMode] = useState<Transition["mode"] | "campaign">(overlay && !overlay.sceneTransition ? "campaign" : initial.mode);
  const [duration, setDuration] = useState(initial.duration);
  const [music, setMusic] = useState(overlay?.sceneMusic ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return <Modal title={overlay ? t("Música e transição da cena") : t("Transição entre overlays")} onClose={() => { if (!busy) onClose(); }}>
    <form onSubmit={event => {
      event.preventDefault();
      setBusy(true); setError("");
      void onSave(mode === "campaign" ? undefined : { mode, duration }, music || undefined)
        .then(onClose).catch(reason => setError(message(reason))).finally(() => setBusy(false));
    }}>
      {overlay && <label>{t("Música da cena")}<select value={music} onChange={event => setMusic(event.target.value)}>
        <option value="">{t("Manter a música atual")}</option>{tracks.filter(track => track.asset).map(track => <option key={track.id} value={track.id}>{track.name}</option>)}
      </select></label>}
      <label>{t("Transição")}<select value={mode} onChange={event => setMode(event.target.value as typeof mode)}>
        {overlay && <option value="campaign">{t("Padrão da campanha")}</option>}
        <option value="dissolve">Dissolve</option><option value="fade">Fade</option><option value="cut">{t("Corte")}</option>
      </select></label>
      {mode !== "cut" && mode !== "campaign" && <label>{t("Duração (")}{duration} ms)
        <input type="range" min={0} max={3000} step={50} value={duration} onChange={event => setDuration(+event.target.value)} />
      </label>}
      <button className="btn primary" disabled={busy}>{t("Salvar")}</button>
      {error && <small className="error-text" role="alert">{t(error)}</small>}
    </form>
  </Modal>;
}
