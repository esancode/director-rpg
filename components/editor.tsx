"use client";
/* eslint-disable @next/next/no-img-element -- uploaded covers keep original framing */

import { ArrowDown, ArrowDownToLine, ArrowLeft, ArrowUp, ArrowUpToLine, Camera, Check, Copy, Eye, EyeOff, GripVertical, ImageIcon, Link2, Lock, Magnet, Maximize, Monitor, MousePointer2, Pencil, Redo2, Save, Trash2, Type, Undo2, Unlock, Video, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type PointerEvent } from "react";
import type { Room } from "livekit-client";
import { importImage, message, readAlphaMask, type AlphaMask, type AssetSource } from "@/lib/client";
import { appendOverlayLayer, constrain, fittedImagePoint, id, kindNames, mainImageOf, makeLayer, moveLayer, overlayImagePosition, positionOverlayImage, snap, type Kind, type Layer, type Overlay, type PublicStage, type Rect, type Slot } from "@/lib/model";
import { layerPosition, safeLink, Stage } from "./stage";
import { useTranslation } from "@/components/language";

export const layerIcons = { camera: Camera, tabletop: Monitor, image: ImageIcon, text: Type };
const handles = ["nw", "n", "ne", "e", "se", "s", "sw", "w"] as const;
type Handle = typeof handles[number];
type Gesture = { id: string; x: number; y: number; start: Rect; mode: "draw" | "move" | Handle; kind?: Kind };
const fieldLabels = { width: "Largura", height: "Altura" } as const;

export function Editor({ initial, stage, slots, room, assets, images, hosted, onSave, onClose, onSlot, onInvite, onCapture, localCapture }: {
  initial: Overlay; stage: PublicStage; slots: Slot[]; room: Room | null; assets: AssetSource; hosted: boolean;
  images: { name: string; label: string }[];
  onSave: (overlay: Overlay) => Promise<void>; onClose: () => void; onSlot: (name: string) => Promise<Slot>;
  onInvite: (slot: string) => void; onCapture: (layer: Layer) => Promise<void>; localCapture: MediaStream | null;
}) {
  const t = useTranslation();
  const [overlay, setOverlay] = useState(initial);
  const current = useRef(initial);
  const saved = useRef(initial);
  const queue = useRef<Promise<void>>(Promise.resolve());
  const past = useRef<Overlay[]>([]);
  const future = useRef<Overlay[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [tool, setTool] = useState<Kind | "select">("select");
  const [zoom, setZoom] = useState(0);
  const [bounds, setBounds] = useState({ w: 500, h: 340 });
  const [preview, setPreview] = useState(false);
  const [hideMainImage, setHideMainImage] = useState(false);
  const [mainImageOpacity, setMainImageOpacity] = useState(1);
  const [snapOn, setSnap] = useState(true);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [guides, setGuides] = useState<{ x?: number; y?: number }>({});
  const [menu, setMenu] = useState<{ x: number; y: number } | null>(null);
  const [dragged, setDragged] = useState("");
  const [status, setStatus] = useState("Salvo");
  const [assetBusy, setAssetBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [slotName, setSlotName] = useState("");
  const [error, setError] = useState("");
  const work = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const alphaMask = useRef<{ src: string; mask: AlphaMask } | null>(null);
  const gesture = useRef<Gesture | null>(null);
  const layer = overlay.layers.find(l => l.id === selected);
  const mainImage = mainImageOf(overlay);
  const mainImageSource = mainImage?.image ? assets(mainImage.image) : "";
  const imagePosition = overlayImagePosition(overlay);

  useEffect(() => {
    if (!mainImageSource) return;
    const controller = new AbortController();
    void readAlphaMask(mainImageSource, controller.signal).then(mask => {
      if (mask && !controller.signal.aborted) alphaMask.current = { src: mainImageSource, mask };
    }).catch(() => undefined);
    return () => { controller.abort(); alphaMask.current = null; };
  }, [mainImageSource]);

  const save = useCallback((next: Overlay) => {
    const pending = queue.current.catch(() => undefined).then(async () => {
      if (saved.current === next) return;
      setStatus("Salvando…");
      try {
        await onSave(next);
        saved.current = next;
        if (current.current === next) setStatus("Salvo");
      } catch (reason) {
        setStatus("Falha ao salvar");
        setError(message(reason));
        throw reason;
      }
    });
    queue.current = pending;
    return pending;
  }, [onSave]);
  useEffect(() => {
    if (overlay === saved.current) return;
    const timer = window.setTimeout(() => void save(overlay).catch(() => undefined), 450);
    return () => window.clearTimeout(timer);
  }, [overlay, save]);
  useEffect(() => {
    const target = work.current;
    if (!target) return;
    const observer = new ResizeObserver(([entry]) => setBounds({ w: entry.contentRect.width - 44, h: entry.contentRect.height - 44 }));
    observer.observe(target);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const prevent = (event: BeforeUnloadEvent) => {
      if (current.current !== saved.current) event.preventDefault();
    };
    window.addEventListener("beforeunload", prevent);
    return () => window.removeEventListener("beforeunload", prevent);
  }, []);

  const commit = useCallback((next: Overlay) => {
    const previous = current.current;
    const preferred = next.mainImageId ?? mainImageOf(previous)?.id;
    const mainImageId = mainImageOf({ ...next, mainImageId: preferred })?.id;
    const composition = mainImageId === next.mainImageId ? next : { ...next, mainImageId };
    past.current = [...past.current.slice(-59), previous];
    future.current = [];
    current.current = composition;
    setOverlay(composition);
    setStatus("Alterado");
  }, []);
  const patch = (changes: Partial<Layer>) => {
    if (selected) commit({ ...current.current, layers: current.current.layers.map(l => l.id === selected ? { ...l, ...changes } : l) });
  };
  const history = useCallback((reverse: boolean) => {
    const from = reverse ? past.current : future.current;
    const to = reverse ? future.current : past.current;
    const next = from.pop();
    if (!next) return;
    to.push(current.current);
    current.current = next;
    setOverlay(next);
    setStatus("Alterado");
  }, []);
  const remove = useCallback(() => {
    const active = current.current.layers.find(l => l.id === selected);
    if (!active || active.locked) return;
    commit({ ...current.current, layers: current.current.layers.filter(l => l.id !== selected) });
    setSelected(null);
    setMenu(null);
  }, [commit, selected]);
  const duplicate = useCallback(() => {
    const active = current.current.layers.find(l => l.id === selected);
    if (!active || current.current.layers.length >= 150) return;
    const next = { ...active, ...constrain({ ...active, x: active.x + .025, y: active.y + .025 }, true), id: id(), name: (active.name + " (cópia)").slice(0, 100), locked: false };
    commit(appendOverlayLayer(current.current, next));
    setSelected(next.id);
    setMenu(null);
  }, [commit, selected]);
  useEffect(() => {
    function keyboard(event: KeyboardEvent) {
      const element = event.target as HTMLElement;
      if (event.key === "Escape") { setMenu(null); setTool("select"); return; }
      if (element.closest("input, textarea, select, [contenteditable]")) return;
      const modifier = event.ctrlKey || event.metaKey;
      const key = event.key.toLowerCase();
      if (modifier && key === "z") { event.preventDefault(); history(!event.shiftKey); }
      if (modifier && key === "y") { event.preventDefault(); history(false); }
      if (modifier && key === "d") { event.preventDefault(); duplicate(); }
      if (modifier && key === "s") { event.preventDefault(); void save(current.current).catch(() => undefined); }
      if (key === "delete" || key === "backspace") { event.preventDefault(); remove(); }
      if (!modifier && key === "v") setTool("select");
      const selectedLayer = current.current.layers.find(l => l.id === selected);
      if (selectedLayer && !selectedLayer.locked && ["arrowleft", "arrowright", "arrowup", "arrowdown"].includes(key)) {
        event.preventDefault();
        const step = event.shiftKey ? .015 : .0025;
        const next = constrain({ ...selectedLayer,
          x: selectedLayer.x + (key === "arrowleft" ? -step : key === "arrowright" ? step : 0),
          y: selectedLayer.y + (key === "arrowup" ? -step : key === "arrowdown" ? step : 0),
        }, true);
        commit({ ...current.current, layers: current.current.layers.map(l => l.id === selected ? { ...l, ...next } : l) });
      }
    }
    window.addEventListener("keydown", keyboard);
    return () => window.removeEventListener("keydown", keyboard);
  }, [commit, duplicate, history, remove, save, selected]);

  function point(event: Pick<PointerEvent, "clientX" | "clientY">) {
    const area = surface.current!.getBoundingClientRect();
    return { x: (event.clientX - area.left) / area.width, y: (event.clientY - area.top) / area.height, w: area.width, h: area.height };
  }
  function layerAt(position: ReturnType<typeof point>) {
    return overlay.layers.findLast(item => {
      if (!item.visible || item.opacity === 0 || (item.kind === "image" && item.locked)) return false;
      if (position.x < item.x || position.y < item.y || position.x >= item.x + item.w || position.y >= item.y + item.h) return false;
      if (item.id !== mainImage?.id) return true;
      if (hideMainImage || mainImageOpacity === 0) return false;
      const mask = alphaMask.current?.src === mainImageSource ? alphaMask.current.mask : null;
      if (!mask) return true;
      const pixel = fittedImagePoint(
        (position.x - item.x) * position.w, (position.y - item.y) * position.h,
        item.w * position.w, item.h * position.h, mask.ratio, item.fit,
      );
      if (!pixel) return false;
      return mask.pixels[Math.floor(pixel.v * mask.height) * mask.width + Math.floor(pixel.u * mask.width)] > 15;
    });
  }
  function begin(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || preview) return;
    setMenu(null);
    const target = event.target as HTMLElement;
    const position = point(event);
    const start = { x: position.x, y: position.y, w: .01, h: .01 };
    if (tool !== "select") {
      if (overlay.layers.length >= 150) { setError("O overlay atingiu o limite de 150 camadas."); return; }
      gesture.current = { ...position, start, id: id(), mode: "draw", kind: tool };
      setSelected(null);
    } else {
      const handle = target.dataset.handle as Handle | undefined;
      const found = handle ? layer : layerAt(position);
      if (!found) { setSelected(null); return; }
      setSelected(found.id);
      if (found.locked) return;
      const mode = handle ?? "move";
      gesture.current = { ...position, start: found, id: found.id, mode };
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  function geometry(event: PointerEvent): { rect: Rect; x?: number; y?: number } | undefined {
    const active = gesture.current;
    if (!active) return;
    const next = point(event);
    const { start, mode } = active;
    const dx = next.x - active.x;
    const dy = next.y - active.y;
    const others = overlay.layers.filter(l => l.id !== active.id && !(l.id === mainImage?.id && hideMainImage));
    if (mode === "draw") return { rect: constrain({ x: Math.min(next.x, start.x), y: Math.min(next.y, start.y), w: Math.abs(dx), h: Math.abs(dy) }) };
    if (mode === "move") return snap({ ...start, x: start.x + dx, y: start.y + dy }, others, 6 / next.w, 6 / next.h, snapOn);
    const left = mode.includes("w"), right = mode.includes("e"), top = mode.includes("n"), bottom = mode.includes("s");
    const visible = others.filter(l => l.visible);
    const nearest = (value: number, guides: number[], gap: number) => guides.filter(g => Math.abs(g - value) <= gap).sort((a, b) => Math.abs(a - value) - Math.abs(b - value))[0];
    const edgeX = left ? start.x + dx : start.x + start.w + dx;
    const edgeY = top ? start.y + dy : start.y + start.h + dy;
    const gx = left || right ? nearest(edgeX, [0, .5, 1, ...visible.flatMap(l => [l.x, l.x + l.w / 2, l.x + l.w])], 6 / next.w) : undefined;
    const gy = top || bottom ? nearest(edgeY, [0, .5, 1, ...visible.flatMap(l => [l.y, l.y + l.h / 2, l.y + l.h])], 6 / next.h) : undefined;
    const x = left ? Math.max(0, Math.min((snapOn ? gx : undefined) ?? edgeX, start.x + start.w - .01)) : start.x;
    const y = top ? Math.max(0, Math.min((snapOn ? gy : undefined) ?? edgeY, start.y + start.h - .01)) : start.y;
    const w = right ? ((snapOn ? gx : undefined) ?? edgeX) - x : start.w + start.x - x;
    const h = bottom ? ((snapOn ? gy : undefined) ?? edgeY) - y : start.h + start.y - y;
    return { rect: constrain({ x, y, w, h }), x: gx, y: gy };
  }
  function pointerMove(event: PointerEvent) {
    const next = geometry(event);
    if (!next) return;
    setDraft(next.rect);
    setGuides(next);
  }
  function clearGesture() {
    gesture.current = null;
    setDraft(null);
    setGuides({});
  }
  function finish(event: PointerEvent) {
    const active = gesture.current;
    const next = geometry(event);
    clearGesture();
    if (!active || !next) return;
    const position = point(event);
    if (Math.hypot((position.x - active.x) * position.w, (position.y - active.y) * position.h) < 3) return;
    if (active.kind) {
      const added = makeLayer(active.kind, next.rect);
      added.name = t(added.name);
      if (added.text) added.text = t(added.text);
      setTool("select");
      const append = (item: Layer) => {
        commit(appendOverlayLayer(current.current, item));
        setSelected(item.id);
      };
      if (active.kind === "camera") {
        const number = slots.reduce((next, slot) => Math.max(next, +(slot.name.match(/^(?:Câmera|Camera) (\d+)$/)?.[1] ?? 0) + 1), 1);
        const name = t("Câmera ") + number;
        setAssetBusy(true);
        asyncError(async () => {
          try {
            const slot = await onSlot(name);
            append({ ...added, name, slot: slot.id });
          } finally { setAssetBusy(false); }
        });
      } else append(added);
    } else {
      commit({ ...overlay, layers: overlay.layers.map(l => l.id === active.id ? { ...l, ...next.rect } : l) });
    }
  }

  function reorder(from: string, to: string) {
    const layers = moveLayer(overlay.layers, from, to);
    if (layers !== overlay.layers) commit({ ...overlay, layers });
  }
  function addMasterCamera() {
    const composition = current.current;
    const existing = composition.layers.find(item => item.kind === "camera" && item.slot === "host");
    setTool("select");
    if (existing) {
      setSelected(existing.id);
      return;
    }
    if (composition.layers.length >= 150) {
      setError("O overlay atingiu o limite de 150 camadas.");
      return;
    }

    const cameraRatio = (16 / 9) * composition.height / composition.width;
    const w = Math.max(.01, Math.min(.24, .24 * cameraRatio));
    const h = Math.max(.01, Math.min(.24, .24 / cameraRatio));
    const margin = .035;
    const center = (1 - w) / 2;
    const right = 1 - w - margin;
    const bottom = 1 - h - margin;
    const positions = [
      [center, bottom], [center, margin],
      [right, bottom], [margin, bottom], [right, margin], [margin, margin],
    ];
    const occupied = composition.layers.filter(item => item.visible && item.kind !== "image");
    const [x, y] = positions.find(([x, y]) => !occupied.some(item =>
      x < item.x + item.w && x + w > item.x && y < item.y + item.h && y + h > item.y
    )) ?? positions[0];
    const camera = { ...makeLayer("camera", { x, y, w, h }, "host"), name: t("Câmera do mestre") };
    commit(appendOverlayLayer(composition, camera));
    setSelected(camera.id);
  }
  function shift(direction: number) {
    const index = overlay.layers.findIndex(l => l.id === selected);
    const neighbor = overlay.layers[index + direction];
    if (selected && index >= 0 && neighbor) reorder(selected, neighbor.id);
    setMenu(null);
  }
  function moveToEdge(front: boolean) {
    const neighbor = front ? overlay.layers.at(-1) : overlay.layers[0];
    if (selected && neighbor) reorder(selected, neighbor.id);
    setMenu(null);
  }
  function renameLayer() {
    setMenu(null);
    nameInput.current?.focus();
    nameInput.current?.select();
  }
  function asyncError(task: () => Promise<unknown>) {
    setError("");
    void task().catch(reason => setError(message(reason)));
  }
  function fileAdded(file: File | undefined, field: "image" | "fallback" | "tabletopCover") {
    if (!file || !selected) return;
    const target = selected;
    setAssetBusy(true);
    asyncError(async () => {
      try {
        const result = await importImage(file, hosted);
        commit({ ...current.current, layers: current.current.layers.map(l => l.id === target ? { ...l, [field]: result.name, ...(field === "image" ? { template: undefined } : {}) } : l) });
      } finally { setAssetBusy(false); }
    });
  }
  const ratio = overlay.width / overlay.height;
  const width = Math.max(1, Math.min(bounds.w, bounds.h * ratio)) * (zoom || 100) / 100;
  const layers = draft && gesture.current?.mode !== "draw"
    ? overlay.layers.map(l => l.id === gesture.current?.id ? { ...l, ...draft } : l)
    : overlay.layers;
  const stageOverlay = { ...overlay, layers: preview ? layers : layers.map(item => item.id === mainImage?.id
    ? { ...item, visible: item.visible && !hideMainImage, opacity: item.opacity * mainImageOpacity }
    : item) };
  const selectedForCanvas = layers.find(l => l.id === selected);
  const activeTool = tool === "select" ? t("Selecionar") : t("Desenhe a região de ") + t(kindNames[tool]).toLowerCase();

  return <section className="editor panel" onClick={() => menu && setMenu(null)}>
    <div className="editor-head">
      <button className="btn" disabled={closing || assetBusy} onClick={() => asyncError(async () => {
        setClosing(true);
        try { await save(current.current); onClose(); } finally { setClosing(false); }
      })}><ArrowLeft />{t(" Voltar")}</button>
      <div><h2>{t("Editor de overlay")}</h2><span className="muted">{overlay.name}</span></div>
      <span className="save-state" aria-live="polite">{status === "Salvo" && <Check size={14} />}{t(status)}</span>
      <button className="btn" aria-pressed={preview} onClick={() => { setPreview(!preview); setMenu(null); }}><Eye /> {preview ? t("Voltar à edição") : "Preview"}</button>
      <button className="btn primary" onClick={() => asyncError(() => save(current.current))}><Save />{t(" Salvar")}</button>
    </div>
    <div className="editor-toolbar" aria-label={t("Ferramentas do editor")}>
      <button className={"tool " + (tool === "select" ? "chosen" : "")} title={t("Selecionar (V)")} aria-pressed={tool === "select"} onClick={() => setTool("select")}><MousePointer2 /></button>
      {(Object.keys(layerIcons) as Kind[]).map(kind => {
        const Icon = layerIcons[kind];
        return <button key={kind} className={"tool " + (tool === kind ? "chosen" : "")} disabled={preview || assetBusy} aria-pressed={tool === kind} onClick={() => setTool(kind)}><Icon />{t(kindNames[kind])}</button>;
      })}
      <button type="button" className="tool" disabled={preview || assetBusy} onClick={addMasterCamera}><Video />{t(" Câmera do mestre")}</button>
      <span className="toolbar-divider" />
      <button className="tool" title={t("Excluir elemento (Delete)")} disabled={!layer || layer.locked} onClick={remove}><Trash2 /></button>
      <button className="tool" title={t("Desfazer (Ctrl+Z)")} disabled={!past.current.length} onClick={() => history(true)}><Undo2 /></button>
      <button className="tool" title={t("Refazer (Ctrl+Shift+Z)")} disabled={!future.current.length} onClick={() => history(false)}><Redo2 /></button>
      <span className="toolbar-spacer" />
      <button className={"tool " + (snapOn ? "chosen" : "")} aria-pressed={snapOn} onClick={() => setSnap(!snapOn)} title={t("Encaixe magnético")}><Magnet /></button>
      <select aria-label={t("Zoom do canvas")} value={zoom} onChange={e => setZoom(+e.target.value)}>
        <option value={0}>{t("Ajustar")}</option>{[50, 75, 100, 125, 150, 200].map(n => <option key={n} value={n}>{n}%</option>)}
      </select>
      <button className="tool" title={t("Ajustar à área disponível")} onClick={() => setZoom(0)}><Maximize /></button>
    </div>
    {!preview && mainImage && <div className="editor-frame-tools" aria-label={t("Moldura durante a edição")}>
      <button className="tool" aria-pressed={mainImage.locked} title={mainImage.locked ? t("Desbloquear moldura") : t("Bloquear moldura")}
        onClick={() => commit({ ...overlay, layers: overlay.layers.map(item => item.id === mainImage.id ? { ...item, locked: !item.locked } : item) })}>
        {mainImage.locked ? <Lock /> : <Unlock />} {mainImage.locked ? t("Moldura bloqueada") : t("Bloquear moldura")}
      </button>
      <button className="tool" aria-pressed={hideMainImage} onClick={() => setHideMainImage(!hideMainImage)}>
        {hideMainImage ? <EyeOff /> : <Eye />} {hideMainImage ? t("Mostrar na edição") : t("Ocultar na edição")}
      </button>
      <label>{t("Opacidade na edição ")}<input type="range" min={0} max={1} step={.01} value={mainImageOpacity} disabled={hideMainImage}
        onChange={event => setMainImageOpacity(+event.target.value)} /><output>{Math.round(mainImageOpacity * 100)}%</output></label>
    </div>}
    {error && <p role="alert" className="inline-error">{t(error)}<button className="icon-btn" title={t("Fechar aviso")} onClick={() => setError("")}><X /></button></p>}
    <div className="editor-body">
      <aside className="layer-panel">
        <h3>{t("Camadas ")}<small>{overlay.layers.length}</small></h3>
        <div className="layer-list">
          {[...overlay.layers].reverse().map(l => {
            const Icon = layerIcons[l.kind];
            return <div key={l.id} className={"layer-row " + (selected === l.id ? "selected" : "")} draggable
              onDragStart={e => { setDragged(l.id); e.dataTransfer.setData("text/plain", l.id); e.dataTransfer.effectAllowed = "move"; }}
              onDragEnd={() => setDragged("")} onDragOver={e => { if (dragged && dragged !== l.id) e.preventDefault(); }}
              onDrop={e => { e.preventDefault(); reorder(dragged, l.id); setDragged(""); }}>
              <GripVertical size={13} className="grip" />
              <button className="layer-pick" onClick={() => { setSelected(l.id); setTool("select"); }}><Icon size={15} /><span>{l.name || t(kindNames[l.kind])}</span></button>
              <button className="mini-icon" title={l.visible ? t("Ocultar camada") : t("Mostrar camada")} onClick={() => commit({ ...overlay, layers: overlay.layers.map(item => item.id === l.id ? { ...item, visible: !item.visible } : item) })}>{l.visible ? <Eye /> : <EyeOff />}</button>
              <button className="mini-icon" title={l.locked ? t("Desbloquear camada") : t("Bloquear camada")} onClick={() => commit({ ...overlay, layers: overlay.layers.map(item => item.id === l.id ? { ...item, locked: !item.locked } : item) })}>{l.locked ? <Lock /> : <Unlock />}</button>
            </div>;
          })}
        </div>
        <div className="layer-actions">
          <button className="tool" title={t("Trazer para frente")} disabled={!layer} onClick={() => moveToEdge(true)}><ArrowUpToLine /></button>
          <button className="tool" title={t("Subir camada")} disabled={!layer} onClick={() => shift(1)}><ArrowUp /></button>
          <button className="tool" title={t("Descer camada")} disabled={!layer} onClick={() => shift(-1)}><ArrowDown /></button>
          <button className="tool" title={t("Enviar para trás")} disabled={!layer} onClick={() => moveToEdge(false)}><ArrowDownToLine /></button>
          <button className="tool" title={t("Renomear camada")} disabled={!layer} onClick={renameLayer}><Pencil /></button>
          <button className="tool" title={t("Duplicar camada (Ctrl+D)")} disabled={!layer} onClick={duplicate}><Copy /></button>
        </div>
      </aside>
      <div className="editor-middle">
        <div className="workarea" ref={work}>
          <div className="workcenter">
            <div className={"surface " + (tool !== "select" && !preview ? "draw-mode" : "")}
              ref={surface} style={{ width, height: width / ratio }}
              onPointerDown={begin} onPointerMove={pointerMove} onPointerUp={finish} onPointerCancel={clearGesture}
              onContextMenu={event => {
                if (preview) return;
                event.preventDefault();
                const target = layerAt(point(event))?.id;
                if (target) setSelected(target);
                if (target || selected) setMenu({ x: Math.min(event.clientX, window.innerWidth - 185), y: Math.min(event.clientY, window.innerHeight - 255) });
              }}>
              <Stage stage={{ ...stage, overlay: stageOverlay }} room={room} assets={assets} preview={!preview} localCapture={localCapture} />
              {!preview && <div className="edit-targets">
                {layers.filter(l => l.visible && l.opacity > 0 && !(l.id === mainImage?.id && hideMainImage)).map(l =>
                  <div key={l.id} data-layer={l.id} className={"edit-target " + (l.locked ? "locked" : "")} style={layerPosition(l)} />)}
                {selectedForCanvas?.visible && <div className="selection" data-layer={selectedForCanvas.id} style={layerPosition(selectedForCanvas)}>
                  <span className="selection-name">{selectedForCanvas.name}</span>
                  {!selectedForCanvas.locked && handles.map(handle => <i key={handle} className={"handle handle-" + handle} data-handle={handle} />)}
                </div>}
                {draft && gesture.current?.mode === "draw" && <div className="selection drawing" style={layerPosition({ ...draft } as Layer)} />}
                {guides.x !== undefined && <div className="guide vertical" style={{ left: guides.x * 100 + "%" }} />}
                {guides.y !== undefined && <div className="guide horizontal" style={{ top: guides.y * 100 + "%" }} />}
              </div>}
            </div>
          </div>
        </div>
        <div className="editor-foot"><span>{preview ? t("Preview da transmissão") : activeTool}</span><span>{overlay.width} × {overlay.height} · {Math.round(width / Math.min(bounds.w, bounds.h * ratio) * 100)}%</span></div>
      </div>
      <aside className="properties">
        <h3>{layer ? t(kindNames[layer.kind]) : t("Composição")}</h3>
        {!layer ? <>
          <label>{t("Proporção")}<select aria-label={t("Proporção da composição")} value={ratio === 16 / 9 ? "16:9" : ratio === 4 / 3 ? "4:3" : ratio === 1 ? "1:1" : ratio === 9 / 16 ? "9:16" : "custom"}
            onChange={e => { const [w, h] = e.target.value.split(":").map(Number); if (h) commit({ ...overlay, width: w * 120, height: h * 120 }); }}>
            {["16:9", "4:3", "1:1", "9:16"].map(a => <option key={a}>{a}</option>)}<option value="custom">{t("Personalizada")}</option>
          </select></label>
          <div className="paired-fields">{(["width", "height"] as const).map(field =>
            <label key={field}>{t(fieldLabels[field])}<input key={overlay[field]} type="number" min={1} max={30000} defaultValue={overlay[field]} onBlur={e => {
              const n = +e.target.value;
              if (Number.isInteger(n) && n >= 1 && n <= 30000 && n !== overlay[field]) commit({ ...overlay, [field]: n });
              else e.target.value = String(overlay[field]);
            }} /></label>)}</div>
        </> : <>
          <label>{t("Nome")}<input ref={nameInput} value={layer.name} maxLength={100} onChange={e => patch({ name: e.target.value })} /></label>
          {layer.kind === "image" && (layer.id === mainImage?.id ? <fieldset className="position-controls">
            <legend>{t("Posição do overlay")}</legend>
            <button type="button" className="btn" aria-pressed={imagePosition === "background"} onClick={() => commit(positionOverlayImage(overlay, "background", layer.id))}>{t("Atrás das câmeras")}</button>
            <button type="button" className="btn" aria-pressed={imagePosition === "frame"} onClick={() => commit(positionOverlayImage(overlay, "frame", layer.id))}>{t("Na frente das câmeras")}</button>
          </fieldset> : <button type="button" className="btn" onClick={() => commit({ ...overlay, mainImageId: layer.id, imagePosition: undefined })}>{t("Definir como imagem principal")}</button>)}
          <label>{t("Opacidade ")}<output>{Math.round(layer.opacity * 100)}%</output><input type="range" value={layer.opacity} min={0} max={1} step={.01} onChange={e => patch({ opacity: +e.target.value })} /></label>
          {layer.kind === "camera" && <>
            <label>{t("Participante")}<select value={layer.slot ?? ""} onChange={e => patch({ slot: e.target.value })}>
              <option value="">{t("Selecionar espaço")}</option><option value="host">{t("Mestre")}</option>{slots.map(s => <option value={s.id} key={s.id}>{s.name}</option>)}
            </select></label>
            <form className="slot-form" onSubmit={e => {
              e.preventDefault();
              const target = layer.id;
              asyncError(async () => {
                const slot = await onSlot(slotName.trim());
                commit({ ...current.current, layers: current.current.layers.map(l => l.id === target ? { ...l, slot: slot.id } : l) });
                setSlotName("");
              });
            }}><input aria-label={t("Nome do novo espaço")} value={slotName} onChange={e => setSlotName(e.target.value)} maxLength={100} placeholder={t("Novo espaço")} /><button className="btn" disabled={!slotName.trim()}>{t("Criar")}</button></form>
            {layer.slot && layer.slot !== "host" && <button className="btn" onClick={() => onInvite(layer.slot!)}><Link2 />{t(" Copiar convite")}</button>}
            <label className="check"><input type="checkbox" checked={layer.mirror ?? false} onChange={e => patch({ mirror: e.target.checked })} />{t("Espelhar vídeo")}</label>
            <label className="check"><input type="checkbox" checked={layer.cameraFrame ?? false} onChange={e => patch({ cameraFrame: e.target.checked })} />{t("Moldura da câmera")}</label>
            <label>{t("Arredondamento")}<input type="range" value={layer.radius ?? 0} min={0} max={50} onChange={e => patch({ radius: +e.target.value })} /></label>
            <label>{t("Zoom da câmera ")}<output>{Math.round((layer.cameraZoom ?? 1) * 100)}%</output><input type="range" min={1} max={3} step={.01} value={layer.cameraZoom ?? 1} onChange={e => patch({ cameraZoom: +e.target.value })} /></label>
            <label>{t("Posição horizontal")}<input type="range" value={layer.focusX ?? .5} min={0} max={1} step={.01} onChange={e => patch({ focusX: +e.target.value })} /></label>
            <label>{t("Posição vertical")}<input type="range" value={layer.focusY ?? .5} min={0} max={1} step={.01} onChange={e => patch({ focusY: +e.target.value })} /></label>
            <label className="btn file-button"><ImageIcon /> {assetBusy ? t("Enviando…") : t("Imagem alternativa")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={assetBusy} onChange={e => { fileAdded(e.target.files?.[0], "fallback"); e.target.value = ""; }} /></label>
            {layer.fallback && <button className="btn" onClick={() => patch({ fallback: undefined })}>{t("Remover imagem alternativa")}</button>}
          </>}
          {(layer.kind === "camera" || layer.kind === "image") && <label>{t("Ajuste")}<select value={layer.fit ?? (layer.kind === "camera" ? "cover" : "contain")} onChange={e => patch({ fit: e.target.value as Layer["fit"] })}>
            <option value="cover">{t("Preencher")}</option><option value="contain">{t("Conter")}</option>
          </select></label>}
          {layer.kind === "image" && <label className="btn file-button"><ImageIcon /> {assetBusy ? t("Enviando…") : layer.image ? t("Trocar imagem") : t("Importar imagem")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={assetBusy} onChange={e => { fileAdded(e.target.files?.[0], "image"); e.target.value = ""; }} /></label>}
          {layer.kind === "text" && <>
            <label>{t("Texto")}<textarea maxLength={1000} value={layer.text ?? ""} onChange={e => patch({ text: e.target.value })} /></label>
            <label>{t("Tamanho")}<input type="range" value={layer.size ?? 4} min={.5} max={30} step={.1} onChange={e => patch({ size: +e.target.value })} /></label>
            <label>{t("Cor")}<input type="color" value={layer.color ?? "#ffffff"} onChange={e => patch({ color: e.target.value })} /></label>
            <label>{t("Alinhamento")}<select value={layer.align ?? "center"} onChange={e => patch({ align: e.target.value as Layer["align"] })}><option value="left">{t("Esquerda")}</option><option value="center">{t("Centro")}</option><option value="right">{t("Direita")}</option></select></label>
            <label className="check"><input type="checkbox" checked={layer.bold ?? false} onChange={e => patch({ bold: e.target.checked })} />{t("Negrito")}</label>
          </>}
          {layer.kind === "tabletop" && <>
            <TabletopUrl key={layer.id} initial={layer.url ?? ""} onChange={url => patch({ url })} />
            <label>{t("Exibição")}<select value={layer.tabletopMode ?? "embed"} onChange={e => patch({ tabletopMode: e.target.value as Layer["tabletopMode"] })}><option value="embed">{t("Incorporar (iframe)")}</option><option value="capture">{t("Compartilhar aba")}</option></select></label>
            {safeLink(layer.url) && <a className="btn" href={safeLink(layer.url)} target="_blank" rel="noreferrer"><Link2 />{t(" Abrir tabletop")}</a>}
            {layer.tabletopMode === "embed" ? <small className="muted">{t("Se o site bloquear a incorporação, use Compartilhar aba.")}</small>
              : <button className="btn" onClick={() => asyncError(() => onCapture(layer))}><Monitor /> {stage.capture ? t("Parar captura") : t("Selecionar aba")}</button>}
            <fieldset className="tabletop-props">
              <legend>{t("Capa do tabletop")}</legend>
              {layer.tabletopCover && <img className="tabletop-cover-thumb" src={assets(layer.tabletopCover)} alt={t("Prévia da capa")} />}
              <label className="btn file-button"><ImageIcon /> {layer.tabletopCover ? t("Substituir imagem") : t("Importar imagem")}
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={assetBusy} onChange={e => {
                  fileAdded(e.target.files?.[0], "tabletopCover"); e.target.value = "";
                }} />
              </label>
              {images.length > 0 && <label>{t("Imagem da biblioteca")}<select value={images.some(item => item.name === layer.tabletopCover) ? layer.tabletopCover : ""}
                onChange={e => { if (e.target.value) patch({ tabletopCover: e.target.value }); }}>
                <option value="">{t("Selecionar imagem")}</option>{images.map(item => <option key={item.name} value={item.name}>{item.label}</option>)}
              </select></label>}
              {(layer.tabletopCover || layer.tabletopTemplate) && <button type="button" className="btn"
                onClick={() => patch({ tabletopCover: undefined, tabletopTemplate: undefined })}>{t("Remover capa")}</button>}
              <label>{t("Encaixe")}<select value={layer.fit ?? "cover"} onChange={e => patch({ fit: e.target.value as Layer["fit"] })}>
                <option value="cover">{t("Preencher")}</option><option value="contain">{t("Conter")}</option></select></label>
              <label>{t("Foco horizontal")}<input type="range" min={0} max={1} step={.01} value={layer.focusX ?? .5} onChange={e => patch({ focusX: +e.target.value })} /></label>
              <label>{t("Foco vertical")}<input type="range" min={0} max={1} step={.01} value={layer.focusY ?? .5} onChange={e => patch({ focusY: +e.target.value })} /></label>
              <label>{t("Arredondamento")}<input type="range" min={0} max={50} value={layer.radius ?? 0} onChange={e => patch({ radius: +e.target.value })} /></label>
            </fieldset>
          </>}
        </>}
      </aside>
    </div>
    {menu && <div className="context-menu" role="group" aria-label={t("Ações da camada")} style={{ left: menu.x, top: menu.y }} onClick={e => e.stopPropagation()}>
      <button onClick={duplicate}><Copy />{t(" Duplicar")}</button><button onClick={() => shift(1)}><ArrowUp />{t(" Subir camada")}</button><button onClick={() => shift(-1)}><ArrowDown />{t(" Descer camada")}</button>
      <button onClick={() => moveToEdge(true)}><ArrowUpToLine />{t(" Trazer para frente")}</button>
      <button onClick={() => moveToEdge(false)}><ArrowDownToLine />{t(" Enviar para trás")}</button>
      <button onClick={renameLayer}><Pencil />{t(" Renomear camada")}</button>
      <button onClick={() => { if (layer) patch({ locked: !layer.locked }); setMenu(null); }}>{layer?.locked ? <Unlock /> : <Lock />} {layer?.locked ? t("Desbloquear") : t("Bloquear")}</button>
      <button onClick={remove} disabled={layer?.locked}><Trash2 />{t(" Excluir")}</button>
    </div>}
  </section>;
}

function TabletopUrl({ initial, onChange }: { initial: string; onChange: (value: string) => void }) {
  const t = useTranslation();
  const [url, setUrl] = useState(initial);
  const [invalid, setInvalid] = useState(false);
  return <label>{t("Link externo")}<input type="url" value={url} placeholder="https://" aria-invalid={invalid} onChange={e => { setUrl(e.target.value); setInvalid(false); }} onBlur={() => {
    const value = url.trim();
    const valid = safeLink(value);
    if (value && !valid) { setInvalid(true); return; }
    if ((valid ?? "") !== initial) onChange(valid ?? "");
  }} />{invalid && <small className="error-text">{t("Informe um endereço HTTP ou HTTPS.")}</small>}</label>;
}
