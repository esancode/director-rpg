"use client";

import { Clapperboard, Clock3, Copy, Download, Eye, EyeOff, Film, Maximize, Mic, Music2, Pause, Pencil, Play, Plus, Repeat2, SkipBack, SkipForward, Square, Trash2, VolumeX, X } from "lucide-react";
import { RoomEvent, type Room } from "livekit-client";
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { cinematicMusicPosition, controlCinematic, dramaticPause, publicCinematic, repeatsCinematicMusic,
  type Cinematic, type CinematicCommand, type CinematicControl, type PublicCinematicPlayback } from "@/lib/cinematics";
import { useCinematicAsset } from "@/lib/cinematic-media";
import { fullscreen, message, type AssetSource } from "@/lib/client";
import type { Overlay, Studio } from "@/lib/model";
import type { MusicTrack } from "@/lib/music-model";
import { CinematicEditor, typingTarget } from "./cinematic-editor";
import { CinematicPlayer, cinematicTime, type MediaStatus } from "./cinematic-player";
import { Teleprompter, usePrompter } from "./teleprompter";
import { useTranslation } from "./language";
import type { DirectorMusic } from "./music-player";

type Ready = { playbackId: string; status: MediaStatus };
type ControlSettings = Pick<CinematicControl, "positionMs" | "holdMusic" | "musicVolume">;
type Move = (control: CinematicControl["control"], settings?: ControlSettings) => Promise<unknown>;
const localNow = () => Date.now();

function newCinematic(name: string): Cinematic {
  const now = new Date().toISOString();
  return { id: crypto.randomUUID(), name, videoAssetId: "", durationMs: 0, videoVolume: 1,
    musicVolume: .7, musicOffsetMs: 0, fadeInMs: 350, fadeOutMs: 500, hideOverlay: true, hideCameras: true,
    tableMusic: "pause", endBehavior: "return", narration: [], pauseMarkers: [], createdAt: now, updatedAt: now };
}

export function CinematicsDesk({ visible, hosted, studio, room, assets, now, act, notify, music, playSceneMusic, renderStage, selectDirection,
  privatePreviewAllowed, beforeLive, pauseCampaign }: {
  visible: boolean; hosted: boolean; studio: Studio; room: Room | null; assets: AssetSource; now: () => number;
  act: (command: CinematicCommand) => Promise<Studio>; notify: (text: string, error?: boolean) => void; music: DirectorMusic;
  playSceneMusic: (track: MusicTrack, fade: number) => Promise<unknown>;
  renderStage: (playback: PublicCinematicPlayback, scene?: Overlay) => ReactNode;
  selectDirection: () => void;
  privatePreviewAllowed: boolean;
  beforeLive: () => Promise<() => void>;
  pauseCampaign: () => void;
}) {
  const t = useTranslation();
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Cinematic>();
  const [rehearsal, setRehearsal] = useState<Cinematic>();
  const [receipts, setReceipts] = useState<Record<string, Ready>>({});
  const [hostReady, setHostReady] = useState(false);
  const [present, setPresent] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const operation = useRef(false);
  const continuingMusic = useRef<string>(undefined);
  const library = studio.cinematics ?? [];
  const session = studio.session;
  const active = session?.cinematic;
  const live = active && library.find(item => item.id === active.id);
  const playback = active?.playback;
  const ready = present.filter(identity => receipts[identity]?.playbackId === playback?.playbackId && receipts[identity]?.status === "ready").length;
  const failed = present.filter(identity => receipts[identity]?.playbackId === playback?.playbackId && receipts[identity]?.status === "error").length;
  const liveId = playback?.status !== "loading" ? playback?.playbackId : undefined;
  const tableMode = live?.tableMusic;
  const info = t("{ready} de {total} prontos · {pending} carregando · {failed} falhas",
    { ready, total: present.length, pending: present.length - ready - failed, failed });

  useEffect(() => {
    if (!room) return;
    const refresh = () => setPresent([...room.remoteParticipants.keys()]);
    const timer = window.setTimeout(refresh, 0);
    const receive = (bytes: Uint8Array, sender?: unknown, _kind?: unknown, topic?: string) => {
      if (topic !== "director-cinematic-ready" || sender) return;
      try {
        const result = JSON.parse(new TextDecoder().decode(bytes));
        if (typeof result.identity === "string" && room.remoteParticipants.has(result.identity) &&
          ["loading", "ready", "error"].includes(result.status)) {
          setReceipts(previous => ({ ...previous, [result.identity]: result }));
        }
      } catch { /* Malformed readiness payload. */ }
    };
    room.on(RoomEvent.DataReceived, receive);
    room.on(RoomEvent.ParticipantConnected, refresh);
    room.on(RoomEvent.ParticipantDisconnected, refresh);
    room.on(RoomEvent.Reconnected, refresh);
    return () => {
      clearTimeout(timer);
      room.off(RoomEvent.DataReceived, receive);
      room.off(RoomEvent.ParticipantConnected, refresh);
      room.off(RoomEvent.ParticipantDisconnected, refresh);
      room.off(RoomEvent.Reconnected, refresh);
    };
  }, [room]);

  useEffect(() => {
    if (!liveId) return;
    const player = music.playback.getState();
    const restore = tableMode === "pause" && !!player.current && !player.paused && !player.pausing;
    if (restore) music.pause();
    if (tableMode === "duck") music.setAttenuation(.25);
    return () => {
      if (tableMode === "duck") music.setAttenuation(1);
      if (restore && continuingMusic.current !== liveId && music.playback.getState().current?.id === player.current?.id) {
        void music.resume()?.catch(() => undefined);
      }
    };
  }, [liveId, music, tableMode]);

  function run(task: () => Promise<unknown>) {
    if (operation.current) return;
    operation.current = true; setRunning(true);
    void task().catch(reason => notify(message(reason), true)).finally(() => { operation.current = false; setRunning(false); });
  }
  async function prepare(item: Cinematic) {
    if (!session) throw new Error("Inicie a sessão primeiro.");
    setHostReady(false); setReceipts({});
    return act({ action: "cinematic-prepare", session: session.id, id: item.id, playbackId: crypto.randomUUID() });
  }
  async function start(item: Cinematic) {
    if (!session) return;
    const prepared = active?.id === item.id && playback?.status === "loading";
    const count = room?.remoteParticipants.size ?? 0;
    if ((prepared ? ready < count || !hostReady : count > 0) &&
      !window.confirm(t("Há dispositivos que ainda não estão prontos. Reproduzir mesmo assim?"))) return;
    const next = prepared ? playback : (await prepare(item)).session?.cinematic?.playback;
    if (!next) return;
    const restore = await beforeLive();
    try {
      await act({ action: "cinematic-control", session: session.id, playbackId: next.playbackId,
        revision: next.revision, control: "start" });
    } catch (error) {
      restore();
      throw error;
    }
  }
  const move: Move = async (control, settings) => {
    if (!session || !playback) return;
    const apply = () => act({ action: "cinematic-control", session: session.id, playbackId: playback.playbackId,
      revision: playback.revision, control, ...settings });
    if (control === "stop" && playback.status !== "loading" && !playback.exit && repeatsCinematicMusic(playback) &&
      playback.musicAssetId && !playback.musicMuted) {
      const track = studio.music?.tracks.find(track => track.asset === playback.musicAssetId);
      const continuation: MusicTrack = {
        id: track?.id ?? playback.playbackId, asset: playback.musicAssetId,
        name: track?.name ?? live?.name ?? t("Música vinculada"), duration: track?.duration ?? null,
        importedAt: track?.importedAt ?? now(), repeat: true, volume: playback.musicVolume,
      };
      const resumed = await music.play(continuation, .18, async () => {
        continuingMusic.current = playback.playbackId;
        try { await apply(); }
        catch (error) { continuingMusic.current = undefined; throw error; }
        return cinematicMusicPosition(playback, now()) / 1000;
      });
      if (!resumed) throw new Error(music.playback.getState().error || t("Não foi possível continuar a música da cinematic."));
      selectDirection();
      return;
    }
    const next = await apply();
    if (control === "ended" && !repeatsCinematicMusic(playback) && live?.endBehavior === "nextScene" && live.nextSceneId === next.active) {
      selectDirection();
      const overlay = next.overlays.find(scene => scene.id === next.active);
      const track = next.music?.tracks.find(track => track.id === overlay?.sceneMusic && track.asset);
      if (track) await playSceneMusic(track, next.music?.crossfade ?? 5);
    }
  };
  const selectedItems = library.filter(item => item.name.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()));
  function privatePreview(task: () => void) {
    if (privatePreviewAllowed) task();
    else notify("Compartilhe apenas a aba externa do mapa antes de abrir a narração privada.", true);
  }
  return <>
    {visible && (selected && privatePreviewAllowed ? <CinematicEditor key={selected.id} initial={selected} hosted={hosted} tracks={studio.music?.tracks ?? []}
      scenes={studio.overlays} save={cinematic => act({ action: "cinematic-save", cinematic })} close={() => setSelected(undefined)} /> :
      <section className="panel page-panel cinema-library">
        <header className="page-head"><h1><Clapperboard /> Cinematics</h1>
          <button className="btn primary" onClick={() => privatePreview(() => setSelected(newCinematic(t("Nova cinematic"))))}><Plus />{t("Criar cinematic")}</button></header>
        {!!library.length && <input type="search" className="cinema-search" aria-label={t("Buscar cinematic")} placeholder={t("Buscar cinematic")}
          value={search} onChange={e => setSearch(e.target.value)} />}
        {!library.length && <div className="cinema-empty"><Film size={36} /><strong>{t("Nenhuma cinematic")}</strong>
          <span>{t("Prepare um vídeo e sincronize a narração para sua próxima sessão.")}</span></div>}
        {!!library.length && !selectedItems.length && <p className="muted">{t("Nenhuma cinematic encontrada.")}</p>}
        {selectedItems.map(item => {
          const prepared = active?.id === item.id && playback?.status === "loading";
          const canStart = !!session && !session.waiting && (!hosted || !!room) && (!active || playback?.status === "loading");
          return <article className="cinema-library-row" key={item.id}>
            <div className="cinema-thumbnail">{item.thumbnailAssetId
              // eslint-disable-next-line @next/next/no-img-element -- signed campaign assets are already thumbnails
              ? <img src={assets(item.thumbnailAssetId)} alt="" /> : <Film />}</div>
            <div className="cinema-library-info"><h2>{item.name}</h2><p>{cinematicTime(item.durationMs)}
              {item.narration.length > 0 && <span title={t("Narração")}><Mic size={14} />{item.narration.length}</span>}
              {item.musicAssetId && <span title={t("Música vinculada")}><Music2 size={14} /></span>}
              {prepared && <span role="status">{info} · {hostReady ? t("Mestre pronto") : t("Mestre carregando")}</span>}</p></div>
            <div className="cinema-tools">
              <button className="btn primary" disabled={!canStart || running} onClick={() => run(() => start(item))}><Play />{t("Reproduzir para a mesa")}</button>
              <button className="btn" onClick={() => privatePreview(() => setRehearsal(item))}><Film />{t("Ensaiar")}</button>
              <button className="icon-btn" title={t("Pré-carregar")} aria-label={t("Pré-carregar")} disabled={!canStart || running}
                onClick={() => run(() => prepare(item))}><Download /></button>
              {prepared && <button className="icon-btn" title={t("Cancelar pré-carregamento")} aria-label={t("Cancelar pré-carregamento")}
                onClick={() => run(() => move("stop"))}><X /></button>}
              <button className="icon-btn" title={t("Editar")} aria-label={t("Editar")} disabled={active?.id === item.id} onClick={() => privatePreview(() => setSelected(item))}><Pencil /></button>
              <button className="icon-btn" title={t("Duplicar")} aria-label={t("Duplicar")} onClick={() => run(() => act({
                action: "cinematic-save", cinematic: { ...structuredClone(item), id: crypto.randomUUID(), name: (item.name + t(" (cópia)")).slice(0, 100),
                  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
              }))}><Copy /></button>
              <button className="icon-btn danger-text" title={t("Excluir")} aria-label={t("Excluir")} disabled={active?.id === item.id} onClick={() => {
                if (window.confirm(t("Excluir a cinematic {name}?", { name: item.name }))) run(() => act({ action: "cinematic-remove", id: item.id }));
              }}><Trash2 /></button>
            </div>
          </article>;
        })}
      </section>)}
    {live && playback && <MasterCinematic key={playback.playbackId} playback={playback} item={live} hosted={hosted} now={now} move={move}
      onReadiness={status => setHostReady(status === "ready")} notify={notify} insight={info} suspended={!!rehearsal || !!session?.waiting}
      pauseCampaign={pauseCampaign}
      background={renderStage(playback)} />}
    {rehearsal && privatePreviewAllowed && <Rehearsal key={rehearsal.id} item={rehearsal} hosted={hosted} close={() => setRehearsal(undefined)}
      scenes={studio.overlays} tracks={studio.music?.tracks ?? []} renderStage={renderStage} notify={notify} />}
  </>;
}

function Rehearsal({ item, hosted, close, notify, scenes, tracks, renderStage }: {
  item: Cinematic; hosted: boolean; close: () => void; scenes: Overlay[]; tracks: MusicTrack[]; notify: (text: string, error?: boolean) => void;
  renderStage: (playback: PublicCinematicPlayback, scene?: Overlay) => ReactNode;
}) {
  const t = useTranslation();
  const [state, setState] = useState(() => ({
    ...publicCinematic(item, crypto.randomUUID(), Date.now()), status: "playing" as PublicCinematicPlayback["status"], serverTimestampMs: Date.now() + 300,
  }));
  const [destination, setDestination] = useState<Overlay>();
  const [clean, setClean] = useState(false);
  const song = tracks.find(track => track.id === destination?.sceneMusic);
  const songSrc = useCinematicAsset(song?.asset, hosted, true);
  const move: Move = async (control, settings) => {
    if (control === "stop") { close(); return; }
    if (control === "ended" && item.endBehavior !== "freeze" && !repeatsCinematicMusic(state)) {
      const scene = item.endBehavior === "nextScene" && scenes.find(o => o.id === item.nextSceneId);
      if (scene) setDestination(scene);
      else close();
      return;
    }
    setState(previous => controlCinematic(previous, { action: "cinematic-control", session: previous.playbackId,
      playbackId: previous.playbackId, revision: previous.revision, control, ...settings }, Date.now()) ?? previous);
  };
  if (destination) return <div className="cinema-session cinema-rehearsal cinema-rehearsal-destination">
    {renderStage(state, destination)}
    {songSrc && <audio src={songSrc} autoPlay loop={song?.repeat} onLoadedMetadata={e => { e.currentTarget.volume = song?.volume ?? 1; }} />}
    <button className="btn cinema-rehearsal-exit" onClick={close}><X />{t("Finalizar ensaio")}</button></div>;
  return <MasterCinematic item={item} playback={state} hosted={hosted} now={localNow} move={move} notify={notify}
    clean={clean} toggleClean={() => setClean(!clean)} background={renderStage(state)} />;
}

function MasterCinematic({ item, playback, hosted, now, move, notify, insight, clean = false, toggleClean,
  onReadiness, background, suspended = false, pauseCampaign }: {
  item: Cinematic; playback: PublicCinematicPlayback; hosted: boolean; now: () => number; move: Move;
  notify: (text: string, error?: boolean) => void; insight?: string; clean?: boolean; toggleClean?: () => void;
  onReadiness?: (status: MediaStatus) => void; background: ReactNode; suspended?: boolean;
  pauseCampaign?: () => void;
}) {
  const t = useTranslation();
  const [preferences, update] = usePrompter();
  const video = useCinematicAsset(item.videoAssetId, hosted);
  const soundtrack = useCinematicAsset(item.musicAssetId, hosted, true);
  const display = useRef<HTMLDivElement>(null);
  const position = useRef(0);
  const consumed = useRef(new Set<string>());
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [draftVolume, setDraftVolume] = useState<number>();
  const musicVolume = draftVolume ?? playback.musicVolume;
  const status = playback.status;
  const usable = status !== "loading" && !suspended;
  useEffect(() => { if (usable) display.current?.focus({ preventScroll: true }); }, [usable]);
  const marker = status === "paused" ? item.pauseMarkers.find(pause => pause.timeMs === playback.positionMs) : undefined;
  const action = async (control: CinematicControl["control"], settings?: ControlSettings) => {
    if (inFlight.current) return false;
    inFlight.current = true; setBusy(true);
    try { await move(control, settings); return true; }
    catch (error) { notify(message(error), true); return false; }
    finally { inFlight.current = false; setBusy(false); }
  };
  const commitMusicVolume = useEffectEvent(async (value: number) => {
    if (inFlight.current) return;
    if (value !== playback.musicVolume) await action("music-volume", { musicVolume: value });
    setDraftVolume(current => current === value ? undefined : current);
  });
  useEffect(() => {
    if (draftVolume === undefined || busy || playback.exit) return;
    const timer = window.setTimeout(() => void commitMusicVolume(draftVolume), 180);
    return () => clearTimeout(timer);
  }, [busy, draftVolume, playback.exit]);
  useEffect(() => {
    if (!playback.exit) return;
    const timer = window.setTimeout(() => { void action("stop"); },
      Math.max(0, playback.exit.startsAt + playback.exit.duration - now()));
    return () => clearTimeout(timer);
  });
  const toggle = () => {
    if (status === "ended") return;
    if (marker) consumed.current.add(marker.id);
    void (status === "playing" ? action("pause", { positionMs: position.current }) : action("resume"));
  };
  const seek = (delta: number) => {
    if (status === "ended") return;
    const next = Math.max(0, Math.min(item.durationMs, position.current + delta));
    for (const pause of item.pauseMarkers) if (pause.timeMs >= next) consumed.current.delete(pause.id);
    position.current = next;
    void action("seek", { positionMs: next });
  };
  function expand() {
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else if (display.current) void fullscreen(display.current).catch(reason => notify(message(reason), true));
  }
  function onPosition(time: number, ended: boolean) {
    const prior = position.current;
    position.current = time;
    if (status !== "playing" || inFlight.current || now() < playback.serverTimestampMs) return;
    const pause = dramaticPause(item.pauseMarkers, Math.min(prior, time), ended ? item.durationMs : time, consumed.current);
    if (pause) {
      consumed.current.add(pause.id);
      void action("pause", { positionMs: pause.timeMs, holdMusic: pause.pauseMusic })
        .then(success => { if (!success) consumed.current.delete(pause.id); });
      return;
    }
    if (ended) void action("ended");
  }
  useEffect(() => {
    if (status === "loading" || suspended) return;
    const shortcut = (event: KeyboardEvent) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey || typingTarget(event)) return;
      const key = event.key.toLowerCase();
      if (![" ", "arrowleft", "arrowright", "n", "m", "f", "escape"].includes(key)) return;
      if (key === "escape" && document.fullscreenElement) return;
      event.preventDefault(); event.stopPropagation();
      if (key === " ") toggle();
      if (key === "arrowleft") seek(-5000);
      if (key === "arrowright") seek(5000);
      if (key === "n") update({ enabled: !preferences.enabled });
      if (key === "m") void action("mute");
      if (key === "f") expand();
      if (key === "escape" && window.confirm(t("Encerrar a cinematic?"))) void action("stop");
    };
    window.addEventListener("keydown", shortcut, true);
    return () => window.removeEventListener("keydown", shortcut, true);
  });
  return <div ref={display} tabIndex={-1} className={"cinema-session" + (status === "loading" || suspended ? " cinema-session-hidden" : "") +
    (playback.exit ? " cinema-session-exit" : "") +
    (toggleClean ? " cinema-rehearsal" : "")}>
    <CinematicPlayer state={playback} videoSrc={video} musicSrc={soundtrack} now={now} background={status === "loading" ? undefined : background}
      onStatus={onReadiness} onPosition={onPosition} voiceVolume={suspended ? 0 : 1} musicVolume={suspended ? 0 : 1}>{time => <>
        {!clean && <Teleprompter item={item} time={time} heldAt={marker?.timeMs} preferences={preferences} />}
        <div className="cinema-session-controls">
          {toggleClean && <button className="btn" onClick={toggleClean}>{t(clean ? "Vista do mestre" : "Vista do jogador")}</button>}
          {!clean && <>
            <span>{cinematicTime(time)} / {cinematicTime(item.durationMs)}</span>
            <button className="icon-btn" title={t("Retroceder 5 segundos")} aria-label={t("Retroceder 5 segundos")} disabled={busy || status === "ended"} onClick={() => seek(-5000)}><SkipBack /></button>
            <button className="icon-btn" title={t(status === "playing" ? "Pausar" : "Continuar")} aria-label={t(status === "playing" ? "Pausar" : "Continuar")}
              disabled={busy || status === "ended"} onClick={toggle}>{status === "playing" ? <Pause /> : <Play />}</button>
            <button className="icon-btn" title={t("Avançar 5 segundos")} aria-label={t("Avançar 5 segundos")} disabled={busy || status === "ended"} onClick={() => seek(5000)}><SkipForward /></button>
            <button className="icon-btn" title="Teleprompter" aria-label="Teleprompter" aria-pressed={preferences.enabled}
              onClick={() => update({ enabled: !preferences.enabled })}>{preferences.enabled ? <Eye /> : <EyeOff />}</button>
            <button className="icon-btn" title={t("Silenciar música da cinematic")} aria-label={t("Silenciar música da cinematic")} aria-pressed={playback.musicMuted}
              disabled={!item.musicAssetId || busy} onClick={() => void action("mute")}><VolumeX /></button>
            {item.musicAssetId && <label className="cinema-session-volume" title={t("Volume da música")}>
              <input type="range" aria-label={t("Volume da música")} min={0} max={1} step={.01}
                value={musicVolume} aria-valuetext={Math.round(musicVolume * 100) + "%"}
                onChange={event => setDraftVolume(event.currentTarget.valueAsNumber)} />
              <output aria-hidden="true">{Math.round(musicVolume * 100)}%</output>
            </label>}
            <button className="icon-btn" title={t("Repetir música da cinematic")} aria-label={t("Repetir música da cinematic")}
              aria-pressed={!!playback.musicLoop} disabled={!item.musicAssetId || !!playback.exit || busy} onClick={() => void action("loop-music")}><Repeat2 /></button>
            {pauseCampaign && <button className="icon-btn" title={t("Pausar campanha")} aria-label={t("Pausar campanha")}
              disabled={busy} onClick={pauseCampaign}><Clock3 /></button>}
            {insight && <small>{insight}</small>}
          </>}
          <button className="icon-btn" title={t("Tela cheia")} aria-label={t("Tela cheia")} onClick={expand}><Maximize /></button>
          <button className="icon-btn danger-text" title={t("Encerrar cinematic")} aria-label={t("Encerrar cinematic")} disabled={busy}
            onClick={() => void action("stop")}><Square /></button>
        </div>
      </>}</CinematicPlayer>
    </div>;
}
