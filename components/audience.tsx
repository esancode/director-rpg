"use client";

import { Camera, CameraOff, Clock3, LogOut, Maximize, Mic, MicOff, Music2, Settings, Video, VolumeX } from "lucide-react";
import { Brand } from "@/components/brand";
import { ConnectionState, RoomEvent } from "livekit-client";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, fullscreen, message, type MediaTicket } from "@/lib/client";
import { cinematicBackdrop, ownCameraMirrored, type PublicStage } from "@/lib/model";
import { sampleClock, type ClockSample } from "@/lib/cinematic-clock";
import { CinematicAudience } from "./cinematic-audience";
import { WaitingView } from "./waiting-screen";
import { CameraMirrorButton, captureError, DevicesPanel, RoomAudio, TrackVideo, useCameraMirror, useMedia, Volume, type Devices, type InputKind } from "./media";
import { LiveStage } from "./stage";
import { LanguagePicker, useTranslation } from "@/components/language";

type Guest = {
  status: "new" | "pending" | "approved" | "denied";
  stage?: PublicStage;
  campaign: string;
  role: "player" | "spectator";
  slotName?: string;
  revision: number;
  serverNow?: number;
};

export function Audience({ session, invite }: { session: string; invite: string }) {
  const t = useTranslation();
  const [guest, setGuest] = useState<Guest | null>(null);
  const deviceKey = "director-devices-" + invite;
  const [devices, updateDevices] = useState<Devices>(() => {
    try { return JSON.parse(sessionStorage.getItem(deviceKey) ?? "{}") as Devices; }
    catch { return {}; }
  });
  const setDevices = (next: Devices) => updateDevices(current => ({ ...current, ...next }));
  useEffect(() => {
    try { sessionStorage.setItem(deviceKey, JSON.stringify(devices)); } catch { /* Device settings still apply in this tab. */ }
  }, [deviceKey, devices]);
  const [error, setError] = useState("");
  const [terminal, setTerminal] = useState(false);
  const [left, setLeft] = useState(false);
  const latest = useRef(-1);
  const clock = useRef<ClockSample | undefined>(undefined);
  const now = useCallback(() => Date.now() + (clock.current?.offset ?? 0), []);
  const query = "?session=" + encodeURIComponent(session) + "&invite=" + encodeURIComponent(invite);
  const refresh = useCallback(async () => {
    const started = Date.now();
    const state = await api<Guest>(undefined, query);
    clock.current = sampleClock(clock.current, state.serverNow, started);
    if (state.revision >= latest.current) { latest.current = state.revision; setGuest(state); }
    setError("");
  }, [query]);
  useEffect(() => {
    if (terminal || left) return;
    let alive = true;
    let timer: number;
    async function poll() {
      try {
        const started = Date.now();
        const state = await api<Guest | { unchanged: true; serverNow?: number }>(undefined, query + "&since=" + latest.current);
        if (alive) clock.current = sampleClock(clock.current, state.serverNow, started);
        if (alive && "unchanged" in state) setError("");
        else if (alive && "revision" in state && state.revision >= latest.current) {
          latest.current = state.revision; setGuest(state); setError("");
        }
      } catch (reason) {
        if (!alive) return;
        setError(message(reason));
        if (reason instanceof ApiError && [403, 404].includes(reason.status)) { setTerminal(true); setGuest(null); }
      }
      if (alive) timer = window.setTimeout(poll, document.hidden ? 6500 : 2400);
    }
    void poll();
    return () => { alive = false; window.clearTimeout(timer); };
  }, [left, query, terminal]);
  const ticket = useCallback(() => api<MediaTicket>({ action: "guestToken", session, invite }), [session, invite]);
  async function apply(name: string) {
    const key = "director-guest-" + invite;
    let proof = sessionStorage.getItem(key);
    if (!proof) {
      proof = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, "0")).join("");
      sessionStorage.setItem(key, proof);
    }
    await api({ action: "apply", name, session, invite, proof });
    await refresh();
  }
  async function leave() {
    try { await api({ action: "leave", session, invite }); }
    finally {
      sessionStorage.removeItem("director-guest-" + invite);
      setLeft(true);
    }
  }
  if (!left && guest?.status === "approved" && guest.stage) return <GuestStage guest={guest} session={session} query={query} devices={devices} setDevices={setDevices} ticket={ticket} leave={leave} refresh={refresh} syncError={error} now={now}
    saveMirror={async mirrored => { await api({ action: "guestCameraMirror", session, invite, mirrored }); await refresh(); }} />;

  return <main className="access-shell"><section className="access-card panel">
    <Brand />
    <h1>{left ? t("Você saiu da sessão") : guest?.campaign ?? t("Entrada da sessão")}</h1>
    {left ? <button className="btn" onClick={() => { latest.current = -1; setGuest(null); setTerminal(false); setLeft(false); }}>{t("Voltar ao convite")}</button> : <>
      {!guest && <p role={error ? "alert" : "status"}>{error ? t(error) : t("Verificando convite…")}</p>}
      {guest?.status === "new" && <Lobby slot={guest.slotName} onApply={apply} devices={devices} setDevices={setDevices} />}
      {guest?.status === "pending" && <div className="lobby-status" role="status"><Clock3 /><strong>{t("Aguardando aprovação")}</strong><p>{t("Quando o mestre aprovar seu pedido, você entrará automaticamente.")}</p></div>}
      {guest?.status === "denied" && <p role="status">{t("O mestre recusou a solicitação. Peça um novo convite para tentar novamente.")}</p>}
      {guest && error && <p role="alert" className="error-text">{t(error)}</p>}
    </>}
    <LanguagePicker />
  </section></main>;
}

const lobbyInputs = [
  { kind: "camera", device: "video", deviceType: "videoinput", label: "Câmera", enabled: "cameraEnabled", Icon: Video },
  { kind: "microphone", device: "audio", deviceType: "audioinput", label: "Microfone", enabled: "microphoneEnabled", Icon: Mic },
] as const;

function Lobby({ slot, onApply, devices, setDevices }: { slot?: string; onApply?: (name: string) => Promise<void>; devices: Devices; setDevices: (devices: Devices) => void }) {
  const t = useTranslation();
  const [items, setItems] = useState<MediaDeviceInfo[]>([]);
  const [streams, setStreams] = useState<Partial<Record<InputKind, MediaStream>>>({});
  const [testing, setTesting] = useState<InputKind | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [issues, setIssues] = useState<Partial<Record<InputKind, string>>>({});
  const meter = useRef<HTMLMeterElement>(null);
  const previews = useRef<Partial<Record<InputKind, MediaStream>>>({});
  const audioContext = useRef<AudioContext | null>(null);
  const mounted = useRef(true);
  const mediaDevice = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  useEffect(() => {
    mounted.current = true;
    const load = () => void mediaDevice?.enumerateDevices().then(setItems).catch(() => undefined);
    load();
    mediaDevice?.addEventListener("devicechange", load);
    return () => {
      mounted.current = false;
      mediaDevice?.removeEventListener("devicechange", load);
      for (const preview of Object.values(previews.current)) preview?.getTracks().forEach(track => track.stop());
      previews.current = {};
      if (audioContext.current) void audioContext.current.close().catch(() => undefined);
      audioContext.current = null;
    };
  }, [mediaDevice]);
  const microphone = streams.microphone;
  useEffect(() => {
    const context = audioContext.current;
    const level = meter.current;
    if (!context || !microphone || !level) return;
    const analyser = context.createAnalyser();
    const source = context.createMediaStreamSource(microphone);
    source.connect(analyser);
    const audio = new Uint8Array(analyser.fftSize);
    let frame: number;
    const tick = () => {
      analyser.getByteTimeDomainData(audio);
      const peak = audio.reduce((max, n) => Math.max(max, Math.abs(n - 128)), 0);
      level.value = peak / 128;
      frame = requestAnimationFrame(tick);
    };
    tick();
    return () => {
      cancelAnimationFrame(frame);
      source.disconnect();
      level.value = 0;
    };
  }, [microphone]);

  async function test(kind: InputKind, deviceId?: string) {
    setIssues(current => ({ ...current, [kind]: undefined }));
    if (!mediaDevice) { setError("Use HTTPS ou localhost para liberar câmera e microfone."); return; }
    setTesting(kind);
    setError("");
    previews.current[kind]?.getTracks().forEach(track => track.stop());
    delete previews.current[kind];
    setStreams({ ...previews.current });
    try {
      if (kind === "microphone") {
        audioContext.current ??= new AudioContext();
        void audioContext.current.resume().catch(() => undefined);
      }
      const selectedDevice = deviceId ? { exact: deviceId } : undefined;
      const preview = await mediaDevice.getUserMedia(kind === "camera"
        ? { video: { deviceId: selectedDevice } }
        : { audio: { deviceId: selectedDevice, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      if (!mounted.current) { preview.getTracks().forEach(track => track.stop()); return; }
      previews.current[kind] = preview;
      setStreams({ ...previews.current });
      void mediaDevice.enumerateDevices().then(list => { if (mounted.current) setItems(list); }).catch(() => undefined);
    } catch (reason) {
      if (mounted.current) setIssues(current => ({ ...current, [kind]: captureError(kind, reason) }));
    } finally { if (mounted.current) setTesting(null); }
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!onApply) return;
    const name = String(new FormData(event.currentTarget).get("name")).trim();
    if (!name) { setError("Informe seu nome."); return; }
    for (const preview of Object.values(previews.current)) preview?.getTracks().forEach(track => track.stop());
    previews.current = {};
    setStreams({});
    setSending(true);
    setError("");
    try { await onApply(name); }
    catch (reason) { if (mounted.current) setError(message(reason)); }
    finally { if (mounted.current) setSending(false); }
  }
  return <form onSubmit={submit}>
    <p className="muted">{slot ? t("Espaço de câmera · ") + slot : t("Prepare seus dispositivos")}</p>
    {onApply && <label>{t("Seu nome")}<input required maxLength={60} name="name" autoComplete="name" placeholder={t("Como você quer aparecer?")} /></label>}
    {lobbyInputs.map(({ kind, device, deviceType, label, enabled, Icon }) => {
      const available = items.filter(item => item.kind === deviceType && item.deviceId && item.deviceId !== "default");
      const selected = devices[device] ?? "";
      const disabled = testing !== null || sending;
      return <fieldset className="lobby-device" key={kind}>
        <legend>{t(label)}</legend>
        <div className="lobby-input">
          <select aria-label={t("{device} selecionado", { device: t(label) })} disabled={disabled} value={selected} onChange={e => {
            const next = e.target.value || undefined;
            setDevices({ [device]: next });
            if (streams[kind]) void test(kind, next);
            else setIssues(current => ({ ...current, [kind]: undefined }));
          }}>
            <option value="">{t("Dispositivo padrão")}</option>
            {selected && !available.some(d => d.deviceId === selected) && <option value={selected}>{t("Dispositivo salvo")}</option>}
            {available.map((item, i) => <option value={item.deviceId} key={item.deviceId}>{item.label || t(label) + " " + (i + 1)}</option>)}
          </select>
          <button type="button" className="btn" disabled={disabled} onClick={() => void test(kind, devices[device])}>
            <Icon /> {testing === kind ? t("Liberando…") : t("Testar {device}", { device: t(label).toLowerCase() })}
          </button>
        </div>
        {kind === "camera"
          ? <div className="lobby-video">{streams.camera ? <TrackVideo stream={streams.camera} style={{ transform: "scaleX(-1)" }} /> : <CameraOff size={24} />}</div>
          : <label className="meter-label">{t("Nível do microfone")}<meter min={0} max={1} ref={meter} aria-label={t("Nível do microfone")} />{streams.microphone && <small>{t("Fale para conferir o nível.")}</small>}</label>}
        {issues[kind] && <small role="alert" className="error-text">{t(issues[kind]!)}</small>}
        {onApply && <label className="lobby-check"><input type="checkbox" checked={devices[enabled] ?? false} onChange={e => setDevices({ [enabled]: e.target.checked })} />
          {kind === "camera" ? t("Entrar com a câmera ligada") : t("Entrar com o microfone ligado")}
        </label>}
      </fieldset>;
    })}
    {!streams.camera && !streams.microphone && <small className="muted">{t("Se a lista só mostrar o dispositivo padrão, faça o teste e permita o acesso para ver as outras entradas.")}</small>}
    {error && <small role="alert" className="error-text">{t(error)}</small>}
    {onApply && <button className="btn primary" disabled={sending || testing !== null}>{sending ? t("Enviando pedido…") : t("Solicitar entrada")}</button>}
  </form>;
}

function PrivateDeviceTest({ initial }: { initial: Devices }) {
  const [devices, setDevices] = useState(initial);
  return <Lobby devices={devices} setDevices={value => setDevices(current => ({ ...current, ...value }))} />;
}

function GuestStage({ guest, session, query, devices, setDevices, ticket, leave, refresh, syncError, saveMirror, now }: {
  guest: Guest; session: string; query: string; devices: Devices; ticket: () => Promise<MediaTicket>; leave: () => Promise<void>;
  setDevices: (devices: Devices) => void; refresh: () => Promise<void>; syncError: string;
  saveMirror: (mirrored: boolean) => Promise<void>;
  now: () => number;
}) {
  const t = useTranslation();
  const hostless = guest.role === "spectator";
  const media = useMedia(session, ticket, devices, !hostless);
  const [show, setShow] = useState(true);
  const [settings, setSettings] = useState(false);
  const [volume, setVolume] = useState(1);
  const [musicVolume, setMusicVolume] = useState(1);
  const [muteMusic, setMuteMusic] = useState(false);
  const [cinemaShowing, setCinemaShowing] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const hideTimer = useRef<number | undefined>(undefined);
  const frame = useRef<HTMLElement>(null);
  const room = media.room;
  const local = room?.localParticipant;
  const ready = room?.state === ConnectionState.Connected;
  const sessionStage = { ...guest.stage!, participants: { ...guest.stage!.participants, host: "host" } };
  const identity = local?.identity;
  const mirror = useCameraMirror(!!identity && ownCameraMirrored(sessionStage, identity), mirrored => {
    setError("");
    return saveMirror(mirrored);
  }, reason => setError(message(reason)));
  const stage = !hostless && identity && mirror.pending
    ? { ...sessionStage, cameraMirrors: { ...sessionStage.cameraMirrors, [identity]: mirror.active } }
    : sessionStage;
  const deviceMessage = Object.values(media.deviceIssues).filter(Boolean).join(" ");
  const wake = useCallback(() => {
    setShow(true);
    window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setShow(false), 3600);
  }, []);
  useEffect(() => {
    hideTimer.current = window.setTimeout(() => setShow(false), 3600);
    return () => window.clearTimeout(hideTimer.current);
  }, []);
  useEffect(() => {
    if (!room) return;
    const sync = (_payload: Uint8Array, _sender?: unknown, _kind?: unknown, topic?: string) => {
      if (topic === "director-stage") void refresh().catch(() => undefined);
    };
    room.on(RoomEvent.DataReceived, sync);
    const connected = () => { void refresh().catch(() => undefined); };
    room.on(RoomEvent.Reconnected, connected);
    return () => { room.off(RoomEvent.DataReceived, sync); room.off(RoomEvent.Reconnected, connected); };
  }, [room, refresh]);
  function run(task: () => Promise<unknown>, kind?: InputKind) {
    setError("");
    if (kind) media.clearDeviceIssue(kind);
    void task().catch(reason => setError(kind ? captureError(kind, reason) : message(reason)));
  }
  const overlay = guest.stage?.overlay;
  const cinematic = stage.cinematic;
  const backdrop = cinematic && cinematicBackdrop(stage, cinematic);
  const waiting = guest.role === "player" ? stage.waiting : undefined;
  return <main ref={frame} className={"audience-stage" + (cinemaShowing ? " cinema-showing" : "") + (waiting ? " waiting-showing" : "")} onPointerMove={wake} onPointerDown={wake} onKeyDown={wake} style={{ "--stage-ratio": overlay ? overlay.width / overlay.height : 16 / 9 } as React.CSSProperties}>
    <LiveStage stage={stage} room={room} assets={name => "/api/assets" + query + "&name=" + encodeURIComponent(name)} />
    {cinematic && !waiting && <CinematicAudience key={cinematic.playbackId} playback={cinematic} query={query} room={room} now={now}
      voice={volume} music={muteMusic ? 0 : musicVolume} onShowing={setCinemaShowing}
      background={backdrop && <div className="cinema-backdrop"><LiveStage stage={backdrop} room={room}
        assets={name => "/api/assets" + query + "&name=" + encodeURIComponent(name)} /></div>} />}
    {waiting && <WaitingView key={waiting.startedAt} waiting={waiting} query={query} now={now} volume={muteMusic ? 0 : musicVolume}
      deviceTest={<PrivateDeviceTest initial={devices} />} />}
    <RoomAudio room={room} volume={volume} musicVolume={waiting || muteMusic ? 0 : musicVolume} />
    {ready && !hostless && (local?.isCameraEnabled || local?.isMicrophoneEnabled) &&
      <span className="guest-broadcasting" role="status">{local.isCameraEnabled && local.isMicrophoneEnabled
        ? t("Câmera e microfone ativos") : local.isCameraEnabled ? t("Câmera ativa") : t("Microfone ativo")}</span>}
    {!ready && !media.error && <div className="guest-connection" role="status">{room?.state === ConnectionState.Reconnecting ? t("Reconectando…") : t("Conectando à transmissão…")}</div>}
    {(media.error || error || syncError || deviceMessage) && <div className="guest-connection error-text" role="alert">
      {t(error || media.error || syncError || deviceMessage || "")}
      {media.error ? <button className="btn" onClick={media.retry}>{t("Reconectar")}</button>
        : ready && !hostless && <button className="btn" onClick={() => { setSettings(true); wake(); }}>{t("Dispositivos")}</button>}
    </div>}
    <div className="guest-dock-edge" aria-hidden="true" onPointerEnter={wake} />
    <div className={"guest-dock " + (show || settings ? "visible" : "")} onFocus={wake}>
      {settings && <div className="guest-settings panel">{!hostless && <DevicesPanel room={room} onError={setError} onSwitch={(kind, value) => {
        setError("");
        setDevices({ [kind === "videoinput" ? "video" : "audio"]: value });
      }} />}
        <div className="guest-volume-settings">
          <div><span>{t("Vozes")}</span><Volume label={t("Volume das vozes")} value={volume} onChange={setVolume} /></div>
          <div><span>{t("Música")}</span><Volume label={t("Volume da música")} value={musicVolume} onChange={setMusicVolume} /></div>
        </div>
      <LanguagePicker />
      </div>}
      <div className="guest-controls" aria-label={t("Controles da sessão")}>
        {!hostless && <>
          <button className="icon-btn" title={local?.isMicrophoneEnabled ? t("Desligar microfone") : t("Ligar microfone")} disabled={!ready} aria-pressed={!!local?.isMicrophoneEnabled} onClick={() => run(async () => {
            const enabled = !local?.isMicrophoneEnabled;
            await local?.setMicrophoneEnabled(enabled, { deviceId: devices.audio });
            setDevices({ microphoneEnabled: enabled });
          }, "microphone")}>{local?.isMicrophoneEnabled ? <Mic /> : <MicOff />}</button>
          <button className="icon-btn" title={local?.isCameraEnabled ? t("Desligar câmera") : t("Ligar câmera")} disabled={!ready} aria-pressed={!!local?.isCameraEnabled} onClick={() => run(async () => {
            const enabled = !local?.isCameraEnabled;
            await local?.setCameraEnabled(enabled, { deviceId: devices.video, resolution: media.resolution });
            setDevices({ cameraEnabled: enabled });
          }, "camera")}>{local?.isCameraEnabled ? <Camera /> : <CameraOff />}</button>
          <CameraMirrorButton active={mirror.active} disabled={!ready || !identity || mirror.pending} onClick={mirror.toggle} />
        </>}
        <button className="icon-btn" title={muteMusic ? t("Ativar música local") : t("Silenciar música local")} aria-pressed={muteMusic} onClick={() => setMuteMusic(!muteMusic)}>{muteMusic ? <VolumeX /> : <Music2 />}</button>
        <button className="icon-btn" title={hostless ? "Volume" : t("Dispositivos e volume")} aria-expanded={settings} onClick={() => setSettings(!settings)}><Settings /></button>
        <button className="icon-btn" title={t("Tela cheia")} onClick={() => frame.current && run(() => fullscreen(frame.current!))}><Maximize /></button>
        <button className="icon-btn danger-text" title={t("Sair da sessão")} disabled={busy} onClick={() => run(async () => { setBusy(true); try { await leave(); } finally { setBusy(false); } })}><LogOut /></button>
      </div>
    </div>
  </main>;
}
