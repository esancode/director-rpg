"use client";

import { ArrowDown, ArrowLeft, ArrowUp, Copy, Film, Maximize, Pause, Play, Plus, RotateCcw, SkipBack, SkipForward, Split, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cinematicSchema, distributeNarration, validNarration, type Cinematic, type NarrationCue, type PauseMarker } from "@/lib/cinematics";
import { importCinematicVideo, useCinematicAsset } from "@/lib/cinematic-media";
import { fullscreen, importImage, message } from "@/lib/client";
import type { Overlay } from "@/lib/model";
import type { MusicTrack } from "@/lib/music-model";
import { CinematicTimeline } from "./cinematic-timeline";
import { cinematicTime } from "./cinematic-player";
import { PrompterSettings, Teleprompter, usePrompter } from "./teleprompter";
import { useLanguage } from "./language";

type Mark = { startMs: number; endMs: number };
type Take = { index: number; startMs: number; rangeStart: number; rangeEnd: number; limit: number;
  marks: Mark[]; gap: boolean; history: { startMs: number; marks: Mark[]; gap: boolean; position: number }[] };

export function typingTarget(event: KeyboardEvent) {
  return event.target instanceof HTMLElement && !!event.target.closest("input, textarea, select, button, [contenteditable], [role=slider]");
}
function TimeField({ label, value, onChange }: { label: string; value: number; onChange: (ms: number) => void }) {
  const [draft, setDraft] = useState<string>();
  return <label>{label}<input className="cinema-time-field" inputMode="decimal" value={draft ?? String(value / 1000)}
    onBlur={() => setDraft(undefined)} onChange={e => {
      const text = e.target.value;
      setDraft(text);
      if (/^\d+(?:[.,]\d{0,3})?$/.test(text)) onChange(Math.round(1000 * Number(text.replace(",", "."))));
    }} /></label>;
}
function IconButton({ icon: Icon, label, action, disabled }: {
  icon: typeof Play; label: string; action: () => void; disabled?: boolean;
}) {
  const { t } = useLanguage();
  return <button className="icon-btn" title={t(label)} aria-label={t(label)} disabled={disabled} onClick={action}><Icon /></button>;
}

export function CinematicEditor({ initial, hosted, tracks, scenes, save, close }: {
  initial: Cinematic; hosted: boolean; tracks: MusicTrack[]; scenes: Overlay[];
  save: (value: Cinematic) => Promise<unknown>; close: () => void;
}) {
  const { t, language } = useLanguage();
  const [history, setHistory] = useState({ past: [] as Cinematic[], item: initial, future: [] as Cinematic[] });
  const item = history.item;
  const [tab, setTab] = useState<"script" | "setup" | "prompter">("script");
  const [selection, setSelection] = useState<string>();
  const [sourceText, setSourceText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [time, setTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [preview, setPreview] = useState(false);
  const [take, setTake] = useState<Take>();
  const [countdown, setCountdown] = useState(0);
  const takeTimer = useRef<number>(0);
  const [rangeEnd, setRangeEnd] = useState("");
  const [preferences, updatePreferences] = usePrompter();
  const src = useCinematicAsset(item.videoAssetId, hosted);
  const video = useRef<HTMLVideoElement>(null);
  const screen = useRef<HTMLDivElement>(null);
  const selected = item.narration.findIndex(cue => cue.id === selection);
  const section = Math.max(0, selected);
  const position = () => Math.round((video.current?.currentTime ?? time / 1000) * 1000);
  function seek(ms: number) {
    const value = Math.max(0, Math.min(item.durationMs, ms));
    if (video.current?.readyState) video.current.currentTime = value / 1000;
    setTime(value);
  }
  function edit(patch: Partial<Cinematic>) {
    setHistory(state => ({ past: [...state.past.slice(-49), state.item], item: { ...state.item, ...patch }, future: [] }));
  }
  function undo() {
    setHistory(state => state.past.length ? { past: state.past.slice(0, -1),
      item: state.past.at(-1)!, future: [state.item, ...state.future] } : state);
  }
  function redo() {
    setHistory(state => state.future.length ? { past: [...state.past, state.item],
      item: state.future[0], future: state.future.slice(1) } : state);
  }
  function run(task: () => Promise<unknown>) {
    setBusy(true); setError("");
    void task().catch(reason => setError(message(reason))).finally(() => setBusy(false));
  }
  function leave() {
    if (item !== initial && !window.confirm(t("Sair sem salvar as alterações?"))) return;
    close();
  }
  function updateCue(cue: NarrationCue) {
    edit({ narration: item.narration.map(other => other.id === cue.id ? cue : other) });
  }
  function applyCues(cues: NarrationCue[]) { edit({ narration: cues }); }
  function toggle() {
    const media = video.current;
    if (!media) return;
    if (!media.paused) media.pause();
    else void media.play().catch(() => setError(t("Seu navegador não conseguiu decodificar este vídeo.")));
  }
  function split(cue: NarrationCue) {
    if (cue.endMs - cue.startMs < 2 || item.narration.length >= 250) return;
    const words = cue.text.split(/\s+/);
    if (words.length < 2) return;
    const midpoint = position() > cue.startMs && position() < cue.endMs ? position() : Math.round((cue.startMs + cue.endMs) / 2);
    const index = Math.round(words.length / 2);
    applyCues(item.narration.flatMap(other => other.id !== cue.id ? [other] : [
      { ...cue, endMs: midpoint, text: words.slice(0, index).join(" ") },
      { ...cue, id: crypto.randomUUID(), startMs: midpoint, text: words.slice(index).join(" ") },
    ]));
  }
  function order(index: number, step: number) {
    const cue = item.narration[index];
    const other = item.narration[index + step];
    if (!other) return;
    applyCues(item.narration.map(candidate => candidate.id === cue.id
      ? { ...other, startMs: cue.startMs, endMs: cue.endMs }
      : candidate.id === other.id ? { ...cue, startMs: other.startMs, endMs: other.endMs } : candidate));
  }
  function editMarker(marker: PauseMarker) {
    edit({ pauseMarkers: item.pauseMarkers.map(p => p.id === marker.id ? marker : p).sort((a, b) => a.timeMs - b.timeMs) });
  }
  function addPause(at: number) {
    const timeMs = Math.max(0, Math.min(at, item.durationMs - 1));
    if (item.pauseMarkers.length >= 100 || item.pauseMarkers.some(p => p.timeMs === timeMs)) return;
    edit({ pauseMarkers: [...item.pauseMarkers, { id: crypto.randomUUID(), timeMs, pauseMusic: true }].sort((a, b) => a.timeMs - b.timeMs) });
  }
  function stopTake() {
    clearInterval(takeTimer.current);
    video.current?.pause();
    setTake(undefined); setCountdown(0);
  }
  function startTake(partial = false) {
    if (!item.narration.length || !item.durationMs || !video.current?.readyState) return;
    const first = partial ? section : 0;
    const last = partial ? Math.min(item.narration.length - 1, Math.max(first, (Number(rangeEnd) || first + 1) - 1)) : item.narration.length - 1;
    if (!window.confirm(t("As marcações do intervalo escolhido serão substituídas ao concluir. Continuar?"))) return;
    video.current.pause();
    screen.current?.focus();
    const startMs = first ? item.narration[first - 1].endMs : 0;
    seek(startMs);
    setTake({ index: first, startMs, rangeStart: first, rangeEnd: last,
      limit: item.narration[last + 1]?.startMs ?? item.durationMs, marks: [], gap: false, history: [] });
    let remaining = 3;
    setCountdown(remaining);
    takeTimer.current = window.setInterval(() => {
      setCountdown(--remaining);
      if (remaining <= 0) { clearInterval(takeTimer.current); void video.current?.play().catch(() => setError(t("Ative a reprodução do vídeo."))); }
    }, 1000);
  }
  function complete(take: Take, marks = take.marks) {
    const next = item.narration.map((cue, index) => ({ ...cue, ...marks[index - take.rangeStart] }));
    if (validNarration(next, item.durationMs)) applyCues(next);
    else setError(t("Revise a duração, os intervalos e as sobreposições."));
    stopTake();
  }
  function mark(gap = false, endAt?: number) {
    if (!take || countdown) return;
    const endMs = Math.min(take.limit, endAt ?? position());
    const history = [...take.history, { startMs: take.startMs, marks: take.marks, gap: take.gap, position: endMs }];
    if (take.gap) { setTake({ ...take, startMs: endMs, gap: false, history }); return; }
    if (endMs <= take.startMs) return;
    const marks = [...take.marks, { startMs: take.startMs, endMs }];
    if (take.index >= take.rangeEnd) { complete(take, marks); return; }
    setTake({ ...take, marks, index: take.index + 1, startMs: endMs, gap, history });
  }
  function unmark() {
    const previous = take?.history.at(-1);
    if (!take || !previous) return;
    seek(previous.position);
    setTake({ ...take, ...previous, index: take.rangeStart + previous.marks.length, history: take.history.slice(0, -1) });
  }
  useEffect(() => () => clearInterval(takeTimer.current), []);
  useEffect(() => {
    if (!take) return;
    function shortcut(e: KeyboardEvent) {
      if (e.repeat || typingTarget(e) || ![" ", "Enter", "Backspace", "Escape"].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation();
      if (e.key === "Escape") stopTake();
      else if (!countdown && e.key === " ") mark();
      else if (!countdown && e.key === "Enter") toggle();
      else if (!countdown && e.key === "Backspace") unmark();
    }
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  });
  return <section className="panel page-panel cinema-editor">
    <header className="page-head"><div className="cinema-tools"><IconButton icon={ArrowLeft} label="Voltar" action={leave} disabled={busy || !!take} /><h1>{item.name}</h1></div>
      <button className="btn primary" disabled={busy || !!take} onClick={() => run(async () => {
        const parsed = cinematicSchema.safeParse({ ...item, updatedAt: new Date().toISOString() });
        if (!parsed.success) throw new Error(item.videoAssetId ? "Revise a duração, os intervalos e as sobreposições." : "Importe um vídeo para salvar a cinematic.");
        const song = tracks.find(track => track.asset === item.musicAssetId && track.asset);
        if (song?.duration && item.musicOffsetMs >= song.duration * 1000) throw new Error("A posição inicial ultrapassa a duração da música.");
        await save(parsed.data); close();
      })}>{t("Salvar cinematic")}</button></header>
    {error && <p className="error-text" role="alert">{t(error)}</p>}
    <div className="cinema-workspace">
      <div className="cinema-preview">
        <div className="cinema-editor-screen" ref={screen} tabIndex={-1}>
          {src ? <video src={src} ref={video} playsInline preload="auto" onLoadedMetadata={e => { e.currentTarget.volume = item.videoVolume; }} onError={() => setError("Vídeo inválido ou incompatível.")}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onTimeUpdate={() => { const ms = position(); setTime(ms); if (take && ms >= take.limit) { video.current?.pause(); mark(false, take.limit); } }}
            onEnded={() => { if (take) mark(false, take.limit); }} /> : <div className="cinema-empty"><Film size={32} />{t("Importe um vídeo para começar.")}</div>}
          {preview && !take && <Teleprompter item={item} time={time} preferences={preferences} />}
          {take && <div className="cinema-recording" role="status">
            {countdown ? <strong className="cinema-countdown">{countdown}</strong> : <>
              <small>{take.index + 1} / {take.rangeEnd + 1} · {cinematicTime(time)}</small>
              <strong>{take.gap ? t("Intervalo sem narração") : item.narration[take.index]?.text}</strong>
              <p>{item.narration[take.index + (take.gap ? 0 : 1)]?.text}</p>
            </>}
          </div>}
        </div>
        <div className="cinema-tools cinema-transport">
          <IconButton icon={RotateCcw} label="Reiniciar" action={() => seek(0)} disabled={!src || !!take} />
          <IconButton icon={SkipBack} label="Retroceder 5 segundos" action={() => seek(position() - 5000)} disabled={!src || !!take} />
          <IconButton icon={playing ? Pause : Play} label={playing ? "Pausar" : "Reproduzir"} action={toggle} disabled={!src || !!countdown} />
          <IconButton icon={SkipForward} label="Avançar 5 segundos" action={() => seek(position() + 5000)} disabled={!src || !!take} />
          <span>{cinematicTime(time)} / {cinematicTime(item.durationMs)}</span>
          <input type="range" aria-label={t("Posição do vídeo")} min={0} max={item.durationMs || 1} value={time} disabled={!!take || !src} onChange={e => seek(+e.target.value)} />
          <IconButton icon={Maximize} label="Tela cheia" action={() => { if (screen.current) void fullscreen(screen.current).catch(() => undefined); }} />
          <button className="btn" aria-pressed={preview} onClick={() => setPreview(!preview)}>Teleprompter</button>
        </div>
        {take && <div className="cinema-tools">
          <button className="btn primary" disabled={!!countdown} onClick={() => mark()}>{t(take.gap ? "Fechar intervalo" : "Marcar trecho")} · Space</button>
          <button className="btn" disabled={!!countdown || take.gap} onClick={() => mark(true)}>{t("Inserir intervalo")}</button>
          <button className="btn" disabled={!take.history.length} onClick={unmark}>{t("Desfazer")} · Backspace</button>
          <button className="btn" onClick={() => complete(take)}>{t("Finalizar ensaio")}</button>
          <button className="btn" onClick={stopTake}>{t("Cancelar")} · Esc</button>
        </div>}
      </div>
      <aside className="cinema-inspector">
        <nav className="cinema-tools" aria-label={t("Editor de cinematic")}>
          {([["script", "Narração"], ["setup", "Configurações"], ["prompter", "Teleprompter"]] as const).map(([id, label]) =>
            <button key={id} className={"btn" + (id === tab ? " primary" : "")} aria-pressed={id === tab} disabled={!!take} onClick={() => setTab(id)}>{t(label)}</button>)}
        </nav>
        {tab === "setup" && <div className="cinema-fields">
          <label>{t("Nome")}<input maxLength={100} value={item.name} onChange={e => edit({ name: e.target.value })} /></label>
          <label className="btn file-button"><Upload />{t(busy ? "Importando…" : "Importar vídeo")}<input type="file" accept=".mp4,.webm,video/mp4,video/webm" disabled={busy} onChange={e => {
            const file = e.target.files?.[0]; e.target.value = "";
            if (file) run(async () => {
              const imported = await importCinematicVideo(file, hosted);
              if (imported.durationMs < item.durationMs && (item.narration.some(c => c.endMs > imported.durationMs) ||
                item.pauseMarkers.some(p => p.timeMs >= imported.durationMs)) && !window.confirm(t("O vídeo é mais curto. Remover trechos e pausas fora da duração?"))) return;
              edit({ ...imported, name: item.videoAssetId ? item.name : imported.name,
                narration: item.narration.filter(c => c.endMs <= imported.durationMs), pauseMarkers: item.pauseMarkers.filter(p => p.timeMs < imported.durationMs) });
              setTime(0);
            });
          }} /></label>
          <label className="btn file-button"><Upload />{t("Trocar miniatura")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e => {
            const file = e.target.files?.[0]; e.target.value = ""; if (file) run(async () => edit({ thumbnailAssetId: (await importImage(file, hosted)).name }));
          }} /></label>
          <label>{t("Volume do vídeo")}<input type="range" min={0} max={1} step={.01} value={item.videoVolume} onChange={e => {
            const volume = +e.target.value; if (video.current) video.current.volume = volume; edit({ videoVolume: volume });
          }} /></label>
          <label>{t("Música")}<select value={item.musicAssetId ?? ""} onChange={e => edit({ musicAssetId: e.target.value || undefined })}>
            <option value="">{t("Sem música")}</option>
            {item.musicAssetId && !tracks.some(track => track.asset === item.musicAssetId) && <option value={item.musicAssetId}>{t("Música vinculada")}</option>}
            {tracks.filter((track, i) => track.asset && tracks.findIndex(other => other.asset === track.asset) === i).map(track =>
              <option key={track.id} value={track.asset}>{track.name}</option>)}
          </select></label>
          <label>{t("Volume da música")}<input type="range" min={0} max={1} step={.01} value={item.musicVolume} onChange={e => edit({ musicVolume: +e.target.value })} /></label>
          <label className="cinema-check"><input type="checkbox" checked={!!item.musicLoop} disabled={!item.musicAssetId}
            onChange={e => edit({ musicLoop: e.target.checked })} />{t("Repetir música da cinematic")}</label>
          {item.musicLoop && item.musicAssetId && <small className="muted">{t("O vídeo fica no último quadro. Ao encerrar, a música continua no mixer da mesa.")}</small>}
          <TimeField label={t("Posição inicial da música (s)")} value={item.musicOffsetMs} onChange={musicOffsetMs => edit({ musicOffsetMs })} />
          <TimeField label={t("Entrada da música na timeline (s)")} value={item.musicStartMs ?? 0} onChange={musicStartMs => edit({ musicStartMs })} />
          <TimeField label="Fade-in (s)" value={item.fadeInMs} onChange={fadeInMs => edit({ fadeInMs })} />
          <TimeField label="Fade-out (s)" value={item.fadeOutMs} onChange={fadeOutMs => edit({ fadeOutMs })} />
          <label>{t("Música da mesa")}<select value={item.tableMusic} onChange={e => edit({ tableMusic: e.target.value as Cinematic["tableMusic"] })}>
            <option value="keep">{t("Manter")}</option><option value="pause">{t("Pausar")}</option><option value="duck">{t("Reduzir volume")}</option>
          </select></label>
          <label>{t("Ao finalizar")}<select value={item.musicLoop && item.musicAssetId ? "freeze" : item.endBehavior}
            disabled={!!(item.musicLoop && item.musicAssetId)} onChange={e => edit({ endBehavior: e.target.value as Cinematic["endBehavior"] })}>
            <option value="return">{t("Retornar à cena anterior")}</option><option value="freeze">{t("Congelar último frame")}</option>
            <option value="nextScene">{t("Transicionar para uma cena")}</option>
          </select></label>
          {item.endBehavior === "nextScene" && !(item.musicLoop && item.musicAssetId) && <label>{t("Cena de destino")}<select value={item.nextSceneId ?? ""} onChange={e => edit({ nextSceneId: e.target.value || undefined })}>
            <option value="">{t("Selecione uma cena")}</option>{scenes.map(scene => <option key={scene.id} value={scene.id}>{scene.name}</option>)}
          </select></label>}
          <label className="cinema-check"><input type="checkbox" checked={item.hideOverlay} onChange={e => edit({ hideOverlay: e.target.checked })} />{t("Ocultar overlay")}</label>
          <label className="cinema-check"><input type="checkbox" checked={item.hideCameras} onChange={e => edit({ hideCameras: e.target.checked })} />{t("Ocultar câmeras")}</label>
        </div>}
        {tab === "prompter" && <PrompterSettings preferences={preferences} update={updatePreferences} />}
        {tab === "script" && <div className="cinema-writing">
          {!src && <button className="btn" onClick={() => setTab("setup")}><Upload />{t("Importar vídeo")}</button>}
          <label>{t("Texto da narração")}<textarea rows={3} value={sourceText} maxLength={60000} onChange={e => setSourceText(e.target.value)} /></label>
          <div className="cinema-tools">
            <button className="btn" disabled={!sourceText.trim() || !item.durationMs || !!take} onClick={() => {
              if (!item.narration.length || window.confirm(t("Substituir os trechos atuais?"))) applyCues(distributeNarration(sourceText, item.durationMs, language));
            }}>{t("Distribuir trechos")}</button>
            <button className="btn" disabled={!item.narration.length || !src || !!take} onClick={() => startTake()}>{t("Sincronizar narrando")}</button>
          </div>
          {selected >= 0 && <div className="cinema-tools"><label>{t("Até o trecho")} <input type="number" min={selected + 1} max={item.narration.length}
            value={rangeEnd || selected + 1} onChange={e => setRangeEnd(e.target.value)} /></label>
            <button className="btn" disabled={!!take || !src} onClick={() => startTake(true)}>{t("Refazer intervalo selecionado")}</button></div>}
          <fieldset disabled={!!take}>
            {item.narration.map((cue, i) => <details key={cue.id} className="cinema-cue" open={selection === cue.id || undefined}
              onToggle={e => { if (e.currentTarget.open) setSelection(cue.id); }}>
              <summary><span>{cinematicTime(cue.startMs)}</span><span>{cue.text}</span></summary>
              <textarea rows={2} aria-label={t("Texto do trecho")} value={cue.text} onChange={e => updateCue({ ...cue, text: e.target.value })} maxLength={4000} />
              <div className="cinema-tools">
                <TimeField label={t("Início (s)")} value={cue.startMs} onChange={startMs => updateCue({ ...cue, startMs })} />
                <TimeField label={t("Fim (s)")} value={cue.endMs} onChange={endMs => updateCue({ ...cue, endMs })} />
                <small>{Math.max(0, (cue.endMs - cue.startMs) / 1000).toFixed(3)} s</small>
              </div>
              <label>{t("Instrução privada")}<input maxLength={1000} value={cue.privateInstruction ?? ""} onChange={e => updateCue({ ...cue, privateInstruction: e.target.value })} /></label>
              <div className="cinema-tools">
                <button className="btn" onClick={() => updateCue({ ...cue, startMs: position() })}>{t("Usar posição no início")}</button>
                <button className="btn" onClick={() => updateCue({ ...cue, endMs: position() })}>{t("Usar posição no fim")}</button>
                <button className="btn" disabled={item.pauseMarkers.length >= 100} onClick={() => addPause(cue.endMs)}>{t("Pausar ao fim do trecho")}</button>
                <IconButton icon={Play} label="Ir para trecho" action={() => seek(cue.startMs)} />
                <IconButton icon={ArrowUp} label="Subir trecho" action={() => order(i, -1)} disabled={i === 0} />
                <IconButton icon={ArrowDown} label="Descer trecho" action={() => order(i, 1)} disabled={i === item.narration.length - 1} />
                <IconButton icon={Split} label="Dividir trecho" action={() => split(cue)} />
                <IconButton icon={Copy} label="Duplicar trecho" disabled={item.narration.length >= 250} action={() => {
                  const endMs = Math.min(item.narration[i + 1]?.startMs ?? item.durationMs, cue.endMs + cue.endMs - cue.startMs);
                  if (endMs <= cue.endMs) { setError(t("Abra espaço após o trecho para duplicá-lo.")); return; }
                  applyCues([...item.narration.slice(0, i + 1), { ...cue, id: crypto.randomUUID(), startMs: cue.endMs, endMs }, ...item.narration.slice(i + 1)]);
                }} />
                <button className="btn" disabled={i === item.narration.length - 1} onClick={() => {
                  const next = item.narration[i + 1];
                  applyCues(item.narration.flatMap((other, index) => index === i ? [{
                    ...cue, endMs: next.endMs, text: cue.text + " " + next.text,
                    privateInstruction: [cue.privateInstruction, next.privateInstruction].filter(Boolean).join(" "),
                  }] : index === i + 1 ? [] : [other]));
                }}>{t("Mesclar com próximo")}</button>
                <IconButton icon={Trash2} label="Excluir trecho" action={() => applyCues(item.narration.filter(other => other.id !== cue.id))} />
              </div>
            </details>)}
            <div className="cinema-tools"><button className="btn" disabled={!item.durationMs || item.narration.length >= 250} onClick={() => {
              const startMs = Math.max(position(), item.narration.at(-1)?.endMs ?? 0);
              if (startMs >= item.durationMs) { setError(t("Abra espaço na timeline para inserir um trecho.")); return; }
              const id = crypto.randomUUID();
              applyCues([...item.narration, { id, text: "", startMs, endMs: Math.min(item.durationMs, startMs + 3000) }]); setSelection(id);
            }}><Plus />{t("Adicionar trecho")}</button>
              <button className="btn" disabled={!item.durationMs || item.pauseMarkers.length >= 100}
                onClick={() => addPause(position())}><Plus />{t("Adicionar pausa")}</button></div>
            {item.pauseMarkers.map(marker => <div className="cinema-marker-edit" key={marker.id}>
              <TimeField label={t("Pausa (s)")} value={marker.timeMs} onChange={timeMs => editMarker({ ...marker, timeMs })} />
              <label>{t("Nota privada")}<input maxLength={1000} value={marker.privateNote ?? ""} onChange={e => editMarker({ ...marker, privateNote: e.target.value })} /></label>
              <label className="cinema-check"><input type="checkbox" checked={marker.pauseMusic} onChange={e => editMarker({ ...marker, pauseMusic: e.target.checked })} />{t("Pausar música")}</label>
              <IconButton icon={Trash2} label="Excluir pausa" action={() => edit({ pauseMarkers: item.pauseMarkers.filter(p => p.id !== marker.id) })} />
            </div>)}
          </fieldset>
        </div>}
      </aside>
    </div>
    <CinematicTimeline item={item} time={time} selection={selection} select={setSelection} seek={take ? () => undefined : seek}
      commit={take ? () => undefined : updateCue} undo={!take && history.past.length ? undo : undefined} redo={!take && history.future.length ? redo : undefined} />
  </section>;
}
