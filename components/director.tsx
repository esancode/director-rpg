"use client";

import {
  Aperture, Camera, CameraOff, ChevronDown, CircleDot, Clapperboard, Crop, Eye, EyeOff,
  ImageIcon, Link2, Maximize, Mic, MicOff, Monitor, MoreHorizontal, Music2, Plus, Radio,
  Settings, Upload, X, Film, Pause, Play,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ConnectionState, RoomEvent, Track, type Room } from "livekit-client";
import {
  api, ApiError, copy, fullscreen, hostAsset, importImage, inspectImage, localAsset, message,
  restoreAssets, storageKey, useStudio, type ImageInspection, type MediaTicket,
} from "@/lib/client";
import { activateOverlay, cinematicBackdrop, defaultCampaignId, defaultTransition, id, makeLayer, moveLayer, newStudio, ownCameraMirrored, prepareStudio, stageOf, type Layer, type Overlay, type OverlayImagePosition, type Slot, type Studio } from "@/lib/model";
import { changeCinematic } from "@/lib/cinematic-state";
import type { CinematicCommand } from "@/lib/cinematics";
import { sampleClock, type ClockSample } from "@/lib/cinematic-clock";
import { CinematicsDesk } from "./cinematics-desk";
import { WaitingSettings } from "./waiting-settings";
import { changeWaiting, type WaitingCommand } from "@/lib/intermission";
import { changeCampaign, type CampaignCommand } from "@/lib/campaigns";
import { emptyMusic, updateMusic, type MusicCommand } from "@/lib/music-model";
import { CameraMirrorButton, captureError, DevicesPanel, getParticipant, ParticipantSignal, RoomAudio, useCameraMirror, useMedia, Volume, type InputKind } from "./media";
import { Editor } from "./editor";
import { MusicDesk } from "./music-desk";
import { Modal } from "./modal";
import { useDirectorMusic } from "./music-player";
import { LiveStage, safeLink, Stage, warmOverlay } from "./stage";
import { CampaignPicker } from "./campaign-picker";
import { SceneDesk } from "./scene-desk";
import { Brand } from "@/components/brand";
import { LanguagePicker, useLanguage } from "@/components/language";

type Page = "direction" | "scenes" | "overlays" | "music" | "settings" | "cinematics";
type Command = { action: string; [key: string]: unknown };
type Result = { studio: Studio; revision: number; live?: boolean; serverNow?: number };
type ImportDialog = { type: "import"; file: File; inspection: ImageInspection; position: OverlayImagePosition };
type DialogData = { type: "rename" | "delete"; overlay: Overlay } | { type: "end" | "devices" | "invite" } | ImportDialog;
const navigation = [
  ["direction", "Direção", Clapperboard], ["scenes", "Cenas", Monitor], ["overlays", "Overlays", ImageIcon],
  ["cinematics", "Cinematics", Film],
  ["music", "Músicas", Music2], ["settings", "Configurações", Settings],
] as const;
function elapsed(start: number, now: number) {
  const seconds = Math.max(0, Math.floor((now - start) / 1000));
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60].map(n => String(n).padStart(2, "0")).join(":");
}
function Clock({ start }: { start?: number }) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!start) return;
    const tick = () => setNow(Date.now());
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [start]);
  return <time>{start ? elapsed(start, now) : "00:00:00"}</time>;
}

export function Director({ hosted }: { hosted: boolean }) {
  const { language, t } = useLanguage();
  const initialTranslation = useRef(t);
  const router = useRouter();
  const { studio, setStudio } = useStudio();
  const localState = useRef<Studio | null>(null);
  const remoteRevision = useRef(-1);
  const clock = useRef<ClockSample | undefined>(undefined);
  const now = useCallback(() => Date.now() + (clock.current?.offset ?? 0), []);
  const [page, setPage] = useState<Page>("direction");
  const [editor, setEditor] = useState<Overlay | null>(null);
  const [accessClosed, setAccessClosed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [dialog, setDialog] = useState<DialogData | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [campaignName, setCampaignName] = useState<string | null>(null);
  const [liveReady, setLiveReady] = useState(false);
  const [captureBusy, setCaptureBusy] = useState(false);
  const [captureSource, setCaptureSource] = useState<{ session: string; stream: MediaStream } | null>(null);
  const displayStream = useRef<MediaStream | null>(null);
  const publishedCapture = useRef<{ room: Room; track: MediaStreamTrack; task: Promise<unknown> } | null>(null);
  const [volume, setVolume] = useState(1);
  const [volumes, setVolumes] = useState<Record<string, number>>({});
  const [playerMenu, setPlayerMenu] = useState<string | null>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const overlayChoice = useRef(0);
  const noticeTimer = useRef<number | undefined>(undefined);
  const assets = hosted ? hostAsset : localAsset;

  const notify = useCallback((text: string, error = false) => {
    setNotice({ text, error });
    window.clearTimeout(noticeTimer.current);
    noticeTimer.current = window.setTimeout(() => setNotice(null), error ? 8000 : 3800);
  }, []);
  const receive = useCallback((value: Result) => {
    if (value.revision >= remoteRevision.current) {
      remoteRevision.current = value.revision;
      setStudio(value.studio);
    }
    if (typeof value.live === "boolean") setLiveReady(value.live);
  }, [setStudio]);
  const load = useCallback(async () => {
    if (hosted) {
      try {
        const started = Date.now();
        const response = await api<Result>();
        clock.current = sampleClock(clock.current, response.serverNow, started);
        receive(response);
      }
      catch (reason) {
        if (reason instanceof ApiError && reason.status === 401) { setAccessClosed(true); setStudio(null); }
        else throw reason;
      }
    } else {
      let value = localState.current;
      if (!value) {
        const raw = localStorage.getItem(storageKey);
        try { value = raw ? prepareStudio(JSON.parse(raw) as Studio) : newStudio(initialTranslation.current); }
        catch { value = newStudio(initialTranslation.current); }
        localStorage.setItem(storageKey, JSON.stringify(value));
        localState.current = value;
        await restoreAssets(value);
      }
      setStudio(value);
    }
  }, [hosted, receive, setStudio]);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void load().catch(reason => notify(message(reason), true)).finally(() => setLoading(false));
    }, 0);
    return () => window.clearTimeout(timer);
  }, [load, notify]);

  const liveSession = studio?.session?.id ?? null;
  const campaignId = studio?.campaignId ?? defaultCampaignId;
  const privateCinematic = !!studio?.session?.cinematic && studio.session.cinematic.playback.status !== "loading";
  const localCapture = captureSource && captureSource.session === liveSession ? captureSource.stream : null;
  useEffect(() => {
    if (!hosted || !liveSession) return;
    let active = true;
    let timer: number;
    async function poll() {
      try {
        const started = Date.now();
        const next = await api<Result | { unchanged: true; serverNow?: number }>(undefined, "?since=" + remoteRevision.current);
        if (active) clock.current = sampleClock(clock.current, next.serverNow, started);
        if (active && "studio" in next) receive(next);
      } catch (error) {
        if (active && error instanceof ApiError && error.status === 401) { setAccessClosed(true); setStudio(null); }
      } finally { if (active) timer = window.setTimeout(poll, document.hidden ? 6500 : 3000); }
    }
    timer = window.setTimeout(poll, 1200);
    return () => { active = false; window.clearTimeout(timer); };
  }, [hosted, liveSession, receive, setStudio]);

  const act = useCallback(async (command: Command) => {
    if (hosted) {
      const started = Date.now();
      const response = await api<Result>({ ...command, campaignGuard: campaignId });
      clock.current = sampleClock(clock.current, response.serverNow, started);
      receive(response);
      return response.studio;
    }
    const old = localState.current;
    if (!old) throw new Error("O estúdio ainda está carregando.");
    if (old.campaignId !== campaignId) throw new Error("A campanha foi alterada.");
    const next = structuredClone(old);
    switch (command.action) {
      case "waiting-settings": case "waiting-toggle":
        changeWaiting(next, command as WaitingCommand); break;
      case "cinematic-save": case "cinematic-remove": case "cinematic-prepare": case "cinematic-control":
        changeCinematic(next, command as CinematicCommand); break;
      case "campaign-create": case "campaign-select": case "campaign-edit": case "campaign-copy": case "campaign-delete": case "campaign-transition":
        changeCampaign(next, command as CampaignCommand); break;
      case "music-add": case "music-attach": case "music-edit": case "music-remove": case "music-move": case "music-mix": case "music-list": case "music-list-remove":
        next.music = updateMusic(next.music, command as MusicCommand);
        break;
      case "campaign": next.campaign = command.name as string; break;
      case "save": {
        const item = command.overlay as Overlay;
        const index = next.overlays.findIndex(o => o.id === item.id);
        if (index < 0) next.overlays.push(item);
        else next.overlays[index] = item;
        next.active ??= item.id;
        break;
      }
      case "active": activateOverlay(next, command.id as string, command.scene ? next.overlays.find(o => o.id === command.id)?.sceneTransition : undefined); break;
      case "overlay-move": next.overlays = moveLayer(next.overlays, command.from as string, command.to as string); break;
      case "remove":
        next.overlays = next.overlays.filter(o => o.id !== command.id);
        if (next.active === command.id) next.active = next.overlays[0]?.id ?? null;
        break;
      case "slot": next.slots.push({ id: command.id as string, name: command.name as string }); break;
      case "start": next.session ??= { id: id(), startedAt: Date.now(), slots: {}, requests: [], spectator: null, capture: null }; break;
      case "end": next.session = null; next.visualTransition = undefined; break;
      case "capture": if (next.session) next.session.capture = command.id as string | null; break;
      case "tabletop-visibility": if (next.session) next.session.tabletopHidden = command.hidden as boolean; break;
      default: throw new Error("Configure o Supabase e o LiveKit para enviar convites online.");
    }
    localStorage.setItem(storageKey, JSON.stringify(next));
    localState.current = next;
    setStudio(next);
    return next;
  }, [campaignId, hosted, receive, setStudio]);
  const save = useCallback(async (overlay: Overlay) => { await act({ action: "save", overlay }); }, [act]);
  const newSlot = useCallback(async (name: string): Promise<Slot> => {
    const slot = { id: id(), name };
    await act({ action: "slot", ...slot });
    return slot;
  }, [act]);
  const hostTicket = useCallback(() => api<MediaTicket>({ action: "hostToken" }), []);
  const media = useMedia(hosted ? liveSession : null, hostTicket);
  const room = media.room;
  const library = studio?.music ?? emptyMusic;
  const music = useDirectorMusic(hosted, liveSession, room, library);
  const local = room?.localParticipant;
  const [masterMediaError, setMasterMediaError] = useState("");
  const baseStage = studio && stageOf(studio);
  const sessionStage = baseStage && { ...baseStage, participants: { ...baseStage.participants, host: "host" } };
  const mirror = useCameraMirror(!!sessionStage && ownCameraMirrored(sessionStage, "host"), async mirrored => {
    await act({ action: "hostCameraMirror", session: liveSession, mirrored });
  }, reason => notify(message(reason), true));
  const stage = sessionStage && mirror.pending
    ? { ...sessionStage, cameraMirrors: { ...sessionStage.cameraMirrors, host: mirror.active } }
    : sessionStage;

  useEffect(() => {
    if (!room) return;
    const sync = (_payload: Uint8Array, _sender?: unknown, _kind?: unknown, topic?: string) => {
      if (topic === "director-stage") void load().catch(() => undefined);
    };
    room.on(RoomEvent.DataReceived, sync);
    return () => { room.off(RoomEvent.DataReceived, sync); };
  }, [room, load]);

  async function toggleMasterMedia(kind: InputKind) {
    if (!local) return;
    setMasterMediaError("");
    try {
      if (kind === "camera") await local.setCameraEnabled(!local.isCameraEnabled, { resolution: media.resolution });
      else await local.setMicrophoneEnabled(!local.isMicrophoneEnabled);
    } catch (reason) { setMasterMediaError(captureError(kind, reason)); }
  }

  const unpublishCapture = useCallback(async () => {
    const outgoing = publishedCapture.current;
    publishedCapture.current = null;
    if (!outgoing) return;
    outgoing.track.stop();
    await outgoing.task.catch(() => undefined);
    await outgoing.room.localParticipant.unpublishTrack(outgoing.track);
  }, []);

  const publishCapture = useCallback(async (stream: MediaStream, target: Room) => {
    if (publishedCapture.current?.room === target && publishedCapture.current.track.readyState === "live") return publishedCapture.current.task;
    if (publishedCapture.current) {
      await unpublishCapture();
      if (publishedCapture.current?.room === target) return publishedCapture.current.task;
    }
    const raw = stream.getVideoTracks()[0];
    if (raw?.readyState !== "live") throw new Error("O navegador encerrou a captura da aba.");
    const track = raw.clone();
    const task = target.localParticipant.publishTrack(track, { source: Track.Source.ScreenShare });
    const outgoing = { room: target, track, task };
    publishedCapture.current = outgoing;
    try { await task; }
    catch (error) {
      track.stop();
      if (publishedCapture.current === outgoing) publishedCapture.current = null;
      throw error;
    }
  }, [unpublishCapture]);

  const tabletopHidden = studio?.session?.tabletopHidden ?? false;
  useEffect(() => {
    if (privateCinematic) { void unpublishCapture().catch(() => undefined); return; }
    if (!room || !localCapture || tabletopHidden || !studio?.session?.capture) return;
    const connect = () => {
      if (room.state === ConnectionState.Connected) void publishCapture(localCapture, room).catch(reason => notify(message(reason), true));
    };
    connect();
    room.on(RoomEvent.Connected, connect);
    room.on(RoomEvent.Reconnected, connect);
    return () => { room.off(RoomEvent.Connected, connect); room.off(RoomEvent.Reconnected, connect); };
  }, [localCapture, notify, privateCinematic, publishCapture, room, studio?.session?.capture, tabletopHidden, unpublishCapture]);
  useEffect(() => () => {
    displayStream.current?.getTracks().forEach(track => track.stop());
    displayStream.current = null;
    void unpublishCapture().catch(() => undefined);
  }, [liveSession, unpublishCapture]);

  function run(task: () => Promise<unknown>) { void task().catch(reason => notify(message(reason), true)); }
  function navigate(next: Page) { setPage(next); setPlayerMenu(null); }
  async function chooseOverlayFile(file?: File) {
    if (!file) return;
    setImporting(true);
    setImportError("");
    try {
      const inspection = await inspectImage(file);
      setDialog({ type: "import", file, inspection, position: inspection.transparent ? "frame" : "background" });
    } finally { setImporting(false); }
  }
  async function handleImport({ file, inspection, position }: ImportDialog) {
    setImporting(true);
    setImportError("");
    try {
      const result = await importImage(file, hosted, inspection);
      const name = file.name.replace(/\.[^.]+$/, "").trim().slice(0, 100) || t("Novo overlay");
      const image = { ...makeLayer("image", { x: 0, y: 0, w: 1, h: 1 }), name: t("Imagem do overlay"), image: result.name, locked: true, fit: "contain" as const };
      const overlay: Overlay = {
        id: id(), name, width: result.width, height: result.height, layers: [image],
        mainImageId: image.id, imagePosition: position,
      };
      await save(overlay);
      await act({ action: "active", id: overlay.id });
      setDialog(null);
      setPage("overlays");
      setEditor(overlay);
      notify("Overlay importado");
    } catch (reason) { setImportError(message(reason)); }
    finally { setImporting(false); }
  }
  async function invite(slot: string) {
    const next = await act({ action: "invite", slot, enabled: true });
    const token = slot === "spectator" ? next.session?.spectator : next.session?.slots[slot];
    if (!token || !next.session) throw new Error("Convite indisponível.");
    await copy(location.origin + "/entrada/" + next.session.id + "/" + token);
    notify(slot === "spectator" ? "Link de espectador copiado" : "Convite copiado");
  }
  async function capture(layer: Layer) {
    const session = studio?.session;
    if (!session) throw new Error("Inicie uma sessão para compartilhar a aba.");
    if (hosted && room?.state !== ConnectionState.Connected) throw new Error("Aguarde a conexão com a sala.");
    const sendCapture = (id: string | null) => act({ action: "capture", id, session: session.id });
    setCaptureBusy(true);
    try {
      if (displayStream.current || room?.localParticipant.isScreenShareEnabled) {
        const raw = displayStream.current;
        displayStream.current = null;
        raw?.getTracks().forEach(track => track.stop());
        setCaptureSource(null);
        await unpublishCapture();
        if (room?.localParticipant.isScreenShareEnabled) await room.localParticipant.setScreenShareEnabled(false);
        await sendCapture(null);
        return;
      }
      if (!navigator.mediaDevices?.getDisplayMedia) throw new Error("O navegador não oferece compartilhamento de aba neste endereço.");
      const displayOptions = { video: true, audio: false, selfBrowserSurface: "exclude" };
      const stream = await navigator.mediaDevices.getDisplayMedia(displayOptions);
      displayStream.current = stream;
      stream.getVideoTracks()[0]?.addEventListener("ended", () => {
        if (displayStream.current !== stream) return;
        displayStream.current = null;
        setCaptureSource(null);
        run(async () => { await unpublishCapture(); await sendCapture(null); });
      }, { once: true });
      try {
        if (room && !session.tabletopHidden) await publishCapture(stream, room);
        await sendCapture(layer.id);
        setCaptureSource({ session: session.id, stream });
      } catch (error) {
        displayStream.current = null;
        stream.getTracks().forEach(track => track.stop());
        await unpublishCapture().catch(() => undefined);
        throw error;
      }
    } finally { setCaptureBusy(false); }
  }

  async function toggleTabletop() {
    const session = studio?.session;
    if (!session) return;
    const hidden = !tabletopHidden;
    setCaptureBusy(true);
    try {
      if (hidden) {
        await unpublishCapture();
        const legacy = room?.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track;
        if (legacy) await legacy.mute();
      } else if (room && displayStream.current) {
        await publishCapture(displayStream.current, room);
      } else {
        const legacy = room?.localParticipant.getTrackPublication(Track.Source.ScreenShare)?.track;
        if (legacy) await legacy.unmute();
      }
      await act({ action: "tabletop-visibility", hidden, session: session.id });
    } catch (error) {
      if (!hidden) await unpublishCapture().catch(() => undefined);
      throw error;
    } finally { setCaptureBusy(false); }
  }
  async function newOverlay() {
    const next: Overlay = { id: id(), name: t("Novo overlay"), width: 1920, height: 1080, layers: [] };
    await save(next);
    setEditor(next);
  }
  async function duplicateOverlay(overlay: Overlay) {
    const layerIds = new Map(overlay.layers.map(layer => [layer.id, id()]));
    await save({ ...overlay, id: id(), name: (overlay.name + t(" (cópia)")).slice(0, 100),
      mainImageId: overlay.mainImageId ? layerIds.get(overlay.mainImageId) : undefined,
      layers: overlay.layers.map(layer => ({ ...layer, id: layerIds.get(layer.id)! })),
    });
    notify("Overlay duplicado");
  }
  async function selectOverlay(overlay: Overlay, scene = false) {
    const attempt = ++overlayChoice.current;
    await Promise.race([warmOverlay(overlay, assets), new Promise(resolve => window.setTimeout(resolve, 220))]);
    if (attempt !== overlayChoice.current) return;
    const next = await act({ action: "active", id: overlay.id, scene });
    const track = scene && next.session && next.music?.tracks.find(item => item.id === overlay.sceneMusic && item.asset);
    if (attempt === overlayChoice.current && track) await music.play(track, next.music?.crossfade ?? 5);
  }
  const toast = notice && <div className={"toast " + (notice.error ? "toast-error" : "")} role={notice.error ? "alert" : "status"}>{t(notice.text)}<button className="icon-btn" title={t("Fechar aviso")} onClick={() => setNotice(null)}><X /></button></div>;
  if (!studio || !stage || accessClosed) return <main className="access-shell">
    <div className="access-card panel">
      <Brand showVersion />
      {loading ? <p role="status">{t("Carregando estúdio…")}</p> : accessClosed
        ? <p>{t("Abra o seu link privado do mestre para continuar.")}</p>
        : <button className="btn" onClick={() => run(load)}>{t("Tentar novamente")}</button>}
    </div>{toast}
  </main>;

  const overlay = stage.overlay;
  const session = studio.session;
  const waiting = !!session?.waiting;
  function toggleWaiting() {
    if (!session || busy) return;
    run(async () => {
      setBusy(true);
      try {
        if (!waiting && document.fullscreenElement?.classList.contains("cinema-session")) await document.exitFullscreen();
        await act({ action: "waiting-toggle", session: session!.id, paused: !waiting });
      } finally { setBusy(false); }
    });
  }
  const approved = session?.requests.filter(r => r.state === "approved") ?? [];
  const pending = session?.requests.filter(r => r.state === "pending") ?? [];
  const cameras = overlay?.layers.filter(layer => layer.kind === "camera" && layer.visible) ?? [];
  const cameraSlots = new Set(cameras.map(layer => layer.slot));
  const players = studio.slots;
  const tabletop = overlay?.layers.filter(layer => layer.kind === "tabletop" && layer.visible) ?? [];
  const captureLayer = tabletop.find(layer => layer.tabletopMode === "capture");
  const captureRunning = !!localCapture || !!local?.isScreenShareEnabled;
  const tabletopStatus = tabletopHidden ? "Oculto" : tabletop.some(layer => layer.tabletopMode === "capture" ? captureRunning : safeLink(layer.url))
    ? "Visível" : "Sem compartilhamento";
  const images = [...new Map(studio.overlays.flatMap(item => item.layers.flatMap(layer =>
    [layer.image, layer.fallback, layer.tabletopCover].flatMap(name =>
      name ? [[name, { name, label: item.name + " · " + layer.name }] as const] : [])
  ))).values()];
  const connected = approved.filter(r => getParticipant(room, r.id)).length;
  const aspect = overlay ? (overlay.width / overlay.height === 16 / 9 ? "16:9" : overlay.width + ":" + overlay.height) : "16:9";
  const frameStyle = { "--stage-ratio": overlay ? overlay.width / overlay.height : 16 / 9 } as React.CSSProperties;
  const upload = <label className="btn primary file-button"><Upload /> {importing ? t("Importando…") : t("Importar overlay")}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={importing} onChange={e => { const file = e.target.files?.[0]; e.target.value = ""; run(() => chooseOverlayFile(file)); }} /></label>;
  const scenes = <SceneDesk key={campaignId} overlays={studio.overlays} active={studio.active} assets={assets} tracks={library.tracks}
    onAir={!!session} transition={studio.transition ?? defaultTransition} onSelect={(item, full) => run(() => selectOverlay(item, full))}
    onOpenLibrary={() => navigate("overlays")} onNew={() => run(newOverlay)}
    onMove={(from, to) => run(() => act({ action: "overlay-move", from, to }))}
    onAction={(action, item) => {
      if (action === "edit") setEditor(item);
      if (action === "duplicate") run(() => duplicateOverlay(item));
      if (action === "rename" || action === "delete") setDialog({ type: action, overlay: item });
    }}
    onSave={save} onTransition={transition => act({ action: "campaign-transition", transition })} />;
  const soundDesk = <MusicDesk key={campaignId} library={library} music={music} hosted={hosted}
    ready={!!session && (!hosted || room?.state === ConnectionState.Connected)} onChange={act} />;

  return <div className="director-shell">
    <header className="topbar">
      <Brand showVersion />
      <CampaignPicker studio={studio} assets={assets} hosted={hosted} disabled={!!editor || importing || captureBusy || busy}
        onChange={act} onSelect={() => { setCampaignName(null); navigate("direction"); }} />
      <div className={"session-status " + (waiting ? "is-waiting" : session ? "is-live" : "")}><span role="status"><CircleDot size={16} />
        {waiting ? t("Campanha em pausa") : session ? (hosted ? t("Ao vivo") : t("Sessão local")) : t("Em espera")}</span><Clock start={session?.startedAt} /></div>
      <div className="top-actions">
        <button className="btn master-media" title={t("Mídia do mestre")}
          aria-label={t("Mídia do mestre") + (local?.isCameraEnabled || local?.isMicrophoneEnabled ? t(", transmitindo") : "")}
          data-broadcasting={!!(local?.isCameraEnabled || local?.isMicrophoneEnabled)}
          onClick={() => setDialog({ type: "devices" })}><Camera /><span>{t("Mídia do mestre")}</span></button>
        <CameraMirrorButton active={mirror.active} disabled={!liveSession || room?.state !== ConnectionState.Connected || mirror.pending} onClick={mirror.toggle} />
        <button className="icon-btn optional-top" title={t("Configurações")} disabled={!!editor} onClick={() => navigate("settings")}><Settings /></button>
        <button className="icon-btn" title={t("Tela cheia")} onClick={() => run(() => fullscreen(document.documentElement))}><Maximize /></button>
        {session && <button className={"btn waiting-toggle" + (waiting ? " primary" : "")} disabled={busy}
          title={t(waiting ? "Retomar campanha" : "Pausar campanha")} aria-label={t(waiting ? "Retomar campanha" : "Pausar campanha")}
          onClick={toggleWaiting}>{waiting ? <Play /> : <Pause />}<span>{t(waiting ? "Retomar campanha" : "Pausar campanha")}</span></button>}
        <button className={"btn session-button " + (session ? "stop" : "primary")} disabled={busy} onClick={() => {
          if (session) setDialog({ type: "end" });
          else run(async () => { setBusy(true); try { await act({ action: "start" }); notify("Sessão iniciada"); } finally { setBusy(false); } });
        }}><Radio />{session ? t("Encerrar sessão") : t("Iniciar sessão")}</button>
      </div>
    </header>
    <aside className="sidebar">
      <nav aria-label={t("Menu principal")}>{navigation.map(([key, label, Icon]) => <button key={key} disabled={!!editor} className={page === key ? "active" : ""} aria-label={t(label)} aria-current={page === key ? "page" : undefined} onClick={() => navigate(key)}><Icon /><span>{t(label)}</span></button>)}</nav>
      <div className="sidebar-sigil" aria-hidden="true" />
      <div className="sidebar-foot"><span/>{hosted ? t("Estúdio online") : t("Estúdio local")}<Link href={language === "en" ? "/guide" : "/guia"} target="_blank" rel="noreferrer" title={t("Guia do mestre")} aria-label={t("Abrir guia do mestre")}><Link2 size={13} /></Link></div>
    </aside>
    <main className={"desk" + (page === "direction" && !editor ? " direction-desk" : "")}>
      {editor ? <Editor key={editor.id} initial={editor} slots={studio.slots} stage={stage} assets={assets} images={images} room={room} hosted={hosted} localCapture={localCapture} onSave={save} onClose={() => setEditor(null)} onSlot={newSlot} onInvite={slot => run(() => invite(slot))} onCapture={capture} /> : <>
        {page === "direction" && <>
          <div className="direction-grid">
            <section className="panel preview-panel">
              <div className="panel-head"><h2><Eye />{t(" Preview da Transmissão")}</h2><div className="panel-actions"><button className="btn aspect" title={t("Editar proporção")} disabled={!overlay} onClick={() => overlay && setEditor(overlay)}>{aspect}<ChevronDown size={13} /></button><button className="icon-btn" title={t("Tela cheia do preview")} onClick={() => previewRef.current && run(() => fullscreen(previewRef.current!))}><Maximize /></button></div></div>
              <div className="preview-frame" ref={previewRef} style={frameStyle}>
                {overlay ? <LiveStage stage={stage} room={room} assets={assets} localCapture={localCapture} />
                  : <div className="direction-empty"><ImageIcon size={28} /><strong>{t("Sem composição nesta campanha")}</strong>
                    <div><button className="btn" onClick={() => run(newOverlay)}><Plus />{t(" Criar primeiro overlay")}</button>{upload}</div>
                  </div>}
              </div>
            </section>
            <section className="panel players-panel">
              <div className="panel-head"><h2><UsersIcon />{t(" Jogadores ")}<span>({connected}/{players.length})</span></h2></div>
              <div className="players-list">
                {players.map(slot => {
                  const application = approved.find(a => a.slot === slot.id);
                  const person = getParticipant(room, application?.id);
                  const isConnected = !!person;
                  return <div key={slot.id} className={"player-row" + (person?.isSpeaking ? " player-speaking" : "")}>
                    <div className="player-icon">{person?.isCameraEnabled ? <Camera /> : <CameraOff />}</div>
                    <div className="player-text"><strong>{application?.name ?? slot.name}</strong><small><i className={isConnected ? "online" : ""} />{isConnected
                      ? cameraSlots.has(slot.id) && person.isCameraEnabled ? t("Conectado · Visível")
                        : cameraSlots.has(slot.id) ? t("Conectado · Câmera desligada") : t("Conectado · Fora do overlay")
                      : application ? t("Desconectado") : session?.slots[slot.id] ? t("Convite ativo") : t("Disponível para convite")}</small></div>
                    <ParticipantSignal participant={person} />
                    <button className="icon-btn player-more" title={t("Controles de ") + slot.name} aria-expanded={playerMenu === slot.id} onClick={() => setPlayerMenu(playerMenu === slot.id ? null : slot.id)}><MoreHorizontal /></button>
                    {playerMenu === slot.id && <div className="player-menu">
                        <button className="btn" disabled={!session || !hosted} onClick={() => { setPlayerMenu(null); run(() => invite(slot.id)); }}><Link2 />{t(" Copiar convite")}</button>
                        {session?.slots[slot.id] && <button className="btn" onClick={() => { setPlayerMenu(null); run(() => act({ action: "invite", slot: slot.id, enabled: false })); }}>{t("Revogar convite")}</button>}
                        {application && <><Volume label={t("Volume de ") + application.name} value={volumes[application.id] ?? 1} onChange={value => setVolumes({ ...volumes, [application.id]: value })} />
                          <button className="btn" onClick={() => { setPlayerMenu(null); run(() => act({ action: "decision", id: application.id, approve: false })); }}>{t("Remover jogador")}</button></>}
                    </div>}
                  </div>;
                })}
                {!players.length && <p className="muted empty-players">{t("Adicione câmeras no editor para criar espaços de jogador.")}</p>}
                {pending.map(request => <div className="request-row" key={request.id}>
                  <strong>{request.name}</strong><small>{studio.slots.find(s => s.id === request.slot)?.name}{t(" · Solicitação de entrada")}</small>
                  <div><button className="btn primary" onClick={() => run(() => act({ action: "decision", id: request.id, approve: true }))}>{t("Aprovar")}</button><button className="btn" onClick={() => run(() => act({ action: "decision", id: request.id, approve: false }))}>{t("Recusar")}</button></div>
                </div>)}
              </div>
              <button className="btn invite-button" disabled={!session || !hosted || !players.some(s => !approved.some(a => a.slot === s.id))} onClick={() => setDialog({ type: "invite" })}><Plus />{t(" Convidar Jogador ")}<Link2 /></button>
            </section>
            <section className="panel overlay-panel">
              <div className="panel-head"><h2><Aperture />{t(" Overlay Atual")}</h2></div>
              <div className="overlay-content">
                <div className="overlay-thumb"><Stage stage={{ ...stage, participants: {} }} assets={assets} preview /></div>
                <p title={overlay?.name}>{overlay?.name ?? t("Sem overlay ativo")}</p>
                <button className="btn" onClick={() => navigate("overlays")}><ImageIcon />{t(" Trocar Overlay")}</button>
                <button className="btn" disabled={!overlay} onClick={() => overlay && setEditor(overlay)}><Crop />{t(" Editar Posições")}</button>
                {cameras.length === 1 && overlay && <label className="featured-camera">{t("Câmera em destaque")}
                  <select value={cameras[0].slot ?? ""} onChange={event => {
                    const slot = event.target.value || undefined;
                    run(() => save({ ...overlay, layers: overlay.layers.map(layer => layer.id === cameras[0].id ? { ...layer, slot } : layer) }));
                  }}>
                    <option value="">{t("Sem vínculo")}</option><option value="host">{t("Mestre")}</option>
                    {players.map(slot => <option key={slot.id} value={slot.id}>{approved.find(person => person.slot === slot.id)?.name ?? slot.name}</option>)}
                  </select>
                </label>}
                {captureLayer && <div className="capture-row">
                  {safeLink(captureLayer.url) && <a className="icon-btn" title={t("Abrir ") + captureLayer.name} href={safeLink(captureLayer.url)} target="_blank" rel="noreferrer"><Link2 /></a>}
                  <button className="btn" disabled={!session || captureBusy} onClick={() => run(() => capture(captureLayer))}>
                    <Monitor /> {captureRunning ? t("Parar captura") : t("Compartilhar aba")}
                  </button>
                </div>}
                {tabletop.length > 0 && <div className="tabletop-control">
                  <small className="muted">Tabletop · {t(tabletopStatus)}</small>
                  <button className="btn" aria-pressed={tabletopHidden} disabled={!session || captureBusy} onClick={() => run(toggleTabletop)}>
                    {tabletopHidden ? <Eye /> : <EyeOff />}{tabletopHidden ? t("Exibir tabletop") : t("Ocultar tabletop")}
                  </button>
                </div>}
              </div>
            </section>
          </div>
          {soundDesk}
          {scenes}
        </>}
        {page === "overlays" && <section className="panel page-panel">
          <div className="page-head"><div><h1>{t("Biblioteca de overlays")}</h1><p>{t("Composições da campanha ")}{studio.campaign}.</p></div>
            <div className="panel-actions"><button className="btn" onClick={() => run(newOverlay)}><Plus />{t(" Novo overlay")}</button>{upload}</div>
          </div>
          <div className="library-grid">{studio.overlays.map(o => <article key={o.id} className={"library-card " + (studio.active === o.id ? "current" : "")}>
            <div className="library-preview"><Stage stage={{ overlay: o, participants: {}, capture: null }} assets={assets} preview /></div>
            <div className="library-name"><h2>{o.name}</h2>{studio.active === o.id && <small>{t("Em uso")}</small>}</div>
            <div className="library-actions">
              <button className="btn" onClick={() => setEditor(o)}><Crop />{t(" Editar")}</button>
              <button className="btn" disabled={studio.active === o.id} onClick={() => run(() => selectOverlay(o))}>{t("Usar")}</button>
              <button className="btn" onClick={() => setDialog({ type: "rename", overlay: o })}>{t("Renomear")}</button>
              <button className="btn" onClick={() => run(() => duplicateOverlay(o))}>{t("Duplicar")}</button>
              <button className="btn danger-text" onClick={() => setDialog({ type: "delete", overlay: o })}>{t("Excluir")}</button>
            </div>
          </article>)}</div>
          {!studio.overlays.length && <p className="muted">{t("Importe uma imagem PNG, JPG ou WebP para começar.")}</p>}
        </section>}
        {page === "music" && soundDesk}
        {page === "scenes" && scenes}
        {page === "settings" && <section className="panel page-panel settings-page">
          <div className="page-head"><div><h1>{t("Configurações")}</h1><p>{t("Campanha, transmissão e acesso à sessão.")}</p></div></div>
          <div className="settings-grid">
            <WaitingSettings key={campaignId} screen={studio.waitingScreen} tracks={library.tracks} hosted={hosted}
              save={screen => act({ action: "waiting-settings", screen })} />
            <div className="setting-card">
              <h2>{t("Idioma da interface")}</h2>
              <p>{t("Escolha o idioma usado neste navegador.")}</p>
              <LanguagePicker />
            </div>
            <form className="setting-card" onSubmit={e => {
              e.preventDefault();
              run(async () => {
                const name = (campaignName ?? studio.campaign).trim();
                if (!name) throw new Error("Informe o nome da campanha.");
                await act({ action: "campaign", name });
                setCampaignName(null); notify("Campanha atualizada");
              });
            }}><h2>{t("Campanha")}</h2><label>{t("Nome da campanha")}<input value={campaignName ?? studio.campaign} maxLength={100} onChange={e => setCampaignName(e.target.value)} required /></label><button className="btn">{t("Salvar nome")}</button></form>
            <div className="setting-card"><h2>{t("Espectadores")}</h2><p>{t("Compartilhe a transmissão com um link de acesso.")}</p>
              <button className="btn" disabled={!hosted || !session} onClick={() => run(() => invite("spectator"))}><Link2 />{t(" Copiar link de espectador")}</button>
              {session?.spectator && <button className="btn" onClick={() => run(async () => { await act({ action: "invite", slot: "spectator", enabled: false }); notify("Acesso de espectadores revogado"); })}>{t("Revogar acesso")}</button>}
            </div>
            <div className="setting-card"><h2>{t("Mídia do mestre")}</h2><p>{!hosted ? t("Configure Supabase e LiveKit para transmitir online.") : liveReady ? t("O mestre pode usar câmera e microfone na sessão.") : t("As variáveis do LiveKit estão pendentes.")}</p><button className="btn" onClick={() => setDialog({ type: "devices" })}><Settings />{t(" Dispositivos e volume")}</button></div>
            {hosted && <div className="setting-card"><h2>{t("Acesso do mestre")}</h2><button className="btn" onClick={() => run(async () => {
              await api({ action: "closeMasterAccess" });
              setStudio(null);
              setAccessClosed(true);
              router.replace("/");
            })}>{t("Fechar acesso neste navegador")}</button></div>}
          </div>
        </section>}
      </>}
      <CinematicsDesk key={campaignId} visible={page === "cinematics" && !editor} hosted={hosted} studio={studio} room={room}
        assets={assets} now={now} act={act} notify={notify} music={music} playSceneMusic={music.play}
        pauseCampaign={toggleWaiting}
        selectDirection={() => navigate("direction")}
        privatePreviewAllowed={!localCapture || localCapture.getVideoTracks()[0]?.getSettings().displaySurface === "browser"}
        beforeLive={async () => {
          const wasPublished = !!publishedCapture.current;
          await unpublishCapture();
          return () => {
            if (wasPublished && room && localCapture) void publishCapture(localCapture, room).catch(reason => notify(message(reason), true));
          };
        }}
        renderStage={(playback, scene) => {
          const backdrop = scene ? { ...stage, overlay: scene, capture: null, visualTransition: undefined }
            : cinematicBackdrop(stage, playback);
          return backdrop && <div className="cinema-backdrop" aria-hidden="true"><LiveStage stage={backdrop} room={room} assets={assets} /></div>;
        }} />
    </main>
    <RoomAudio room={room} volumes={volumes} volume={volume} />
    {media.error && <div className="media-error" role="alert">{t(media.error)}<button className="btn" onClick={media.retry}>{t("Reconectar")}</button></div>}
    {toast}
    {dialog && <Modal title={dialog.type === "import" ? t("Importar overlay") : dialog.type === "rename" ? t("Renomear overlay") : dialog.type === "delete" ? t("Excluir overlay") : dialog.type === "end" ? t("Encerrar sessão") : dialog.type === "invite" ? t("Convidar jogador") : t("Mídia do mestre")}
      onClose={() => { if (dialog.type === "import" && importing) return; setDialog(null); setMasterMediaError(""); }}>
      {dialog.type === "import" && <form onSubmit={e => { e.preventDefault(); if (!importing) void handleImport(dialog); }}>
        <p className="import-file-name" title={dialog.file.name}>{dialog.file.name}</p>
        <fieldset className="import-position" disabled={importing}>
          <legend>{t("Posição do overlay")}</legend>
          {(["background", "frame"] as const).map(position => <label className={"import-option " + (dialog.position === position ? "selected" : "")} key={position}>
            <input type="radio" name="overlay-position" value={position} checked={dialog.position === position}
              onChange={() => setDialog({ ...dialog, position })} />
            <span className={"position-diagram " + position} aria-hidden="true"><i /><span><Camera size={15} /></span></span>
            <strong>{position === "frame" ? t("Usar como moldura") : t("Usar como fundo")}</strong>
            <small>{position === "frame" ? t("Na frente das câmeras") : t("Atrás das câmeras")}</small>
          </label>)}
        </fieldset>
        {dialog.inspection.transparent && <small className="muted">{t("A imagem tem transparência. Sugerimos usar como moldura.")}</small>}
        {importError && <small className="error-text" role="alert">{t(importError)}</small>}
        <button type="submit" className="btn primary" disabled={importing}><Upload /> {importing ? t("Importando…") : t("Importar overlay")}</button>
      </form>}
      {dialog.type === "invite" && <div className="device-modal">
        <p>{t("Escolha o espaço de câmera para copiar seu convite.")}</p>
        {players.filter(slot => !approved.some(person => person.slot === slot.id)).map(slot => <button key={slot.id} className="btn" onClick={() => run(async () => { await invite(slot.id); setDialog(null); })}><Link2 /> {slot.name}</button>)}
      </div>}
      {dialog.type === "rename" && <form onSubmit={e => {
        e.preventDefault();
        const name = String(new FormData(e.currentTarget).get("name")).trim();
        if (name) run(async () => { await save({ ...dialog.overlay, name }); setDialog(null); });
      }}><label>{t("Nome")}<input name="name" defaultValue={dialog.overlay.name} required maxLength={100} autoFocus /></label><button className="btn primary">{t("Salvar nome")}</button></form>}
      {dialog.type === "delete" && <><p>{t("Excluir ")}<strong>{dialog.overlay.name}</strong>{t(" da biblioteca?")}</p><button className="btn primary" onClick={() => run(async () => { await act({ action: "remove", id: dialog.overlay.id }); setDialog(null); notify("Overlay excluído"); })}>{t("Excluir overlay")}</button></>}
      {dialog.type === "end" && <><p>{t("Os convites expiram e os participantes são desconectados ao encerrar.")}</p><button className="btn primary" onClick={() => run(async () => { await act({ action: "end" }); setDialog(null); notify("Sessão encerrada"); })}>{t("Encerrar sessão")}</button></>}
      {dialog.type === "devices" && <div className="device-modal">
        <p>{room?.state === ConnectionState.Connected ? t("Sala conectada") : hosted ? t("Inicie uma sessão para conectar seus dispositivos.") : t("Estúdio local. A transmissão online exige LiveKit.")}</p>
        <div className="device-toggles">
          <button className="btn" disabled={!local || room?.state !== ConnectionState.Connected} aria-pressed={!!local?.isMicrophoneEnabled} onClick={() => void toggleMasterMedia("microphone")}>{local?.isMicrophoneEnabled ? <Mic /> : <MicOff />} {local?.isMicrophoneEnabled ? t("Desligar microfone") : t("Ligar microfone")}</button>
          <button className="btn" disabled={!local || room?.state !== ConnectionState.Connected} aria-pressed={!!local?.isCameraEnabled} onClick={() => void toggleMasterMedia("camera")}>{local?.isCameraEnabled ? <Camera /> : <CameraOff />} {local?.isCameraEnabled ? t("Desligar câmera") : t("Ligar câmera")}</button>
        </div>
        <DevicesPanel room={room} onError={setMasterMediaError} onSwitch={() => setMasterMediaError("")} />
        {masterMediaError && <small className="error-text" role="alert">{t(masterMediaError)}</small>}
        <Volume value={volume} onChange={setVolume} label={t("Volume geral recebido")} />
        {hosted && <small className="muted">{t("Para exibir seu vídeo no overlay, abra Editar Posições e clique em Câmera do mestre.")}</small>}
      </div>}
    </Modal>}
  </div>;
}


function UsersIcon() {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2m20 0v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/><circle cx="9" cy="7" r="4"/></svg>;
}
