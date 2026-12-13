"use client";

import { AudioLines, Camera, CameraOff, FlipHorizontal2, Headphones, Mic, MicOff, Volume2 } from "lucide-react";
import { ConnectionState, RemoteAudioTrack, Room, RoomEvent, Track, type Participant, type VideoTrack } from "livekit-client";
import { useEffect, useOptimistic, useRef, useState, useTransition } from "react";
import { message, type MediaTicket } from "@/lib/client";
import { musicTrackName } from "@/lib/music-model";
import { useTranslation } from "@/components/language";

const audioCaptureDefaults = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
export type Devices = { audio?: string; video?: string; microphoneEnabled?: boolean; cameraEnabled?: boolean };
export type InputKind = "camera" | "microphone";
export type Media = ReturnType<typeof useMedia>;

export function useCameraMirror(mirrored: boolean, save: (next: boolean) => Promise<void>, onError: (error: unknown) => void) {
  const [active, setActive] = useOptimistic(mirrored);
  const [pending, startTransition] = useTransition();
  const toggle = () => startTransition(async () => {
    setActive(!active);
    try { await save(!active); }
    catch (error) { onError(error); }
  });
  return { active, pending, toggle };
}

export function CameraMirrorButton({ active, disabled, onClick }: {
  active: boolean; disabled: boolean; onClick: () => void;
}) {
  const t = useTranslation();
  return <button type="button" className="icon-btn camera-mirror" title={t("Espelhar câmera")} aria-label={t("Espelhar câmera")}
    aria-pressed={active} disabled={disabled} onClick={onClick}><FlipHorizontal2 aria-hidden="true" /></button>;
}

export function captureError(kind: InputKind, reason: unknown) {
  const label = kind === "camera" ? "Câmera" : "Microfone";
  const name = reason instanceof Error ? reason.name : "";
  switch (name) {
    case "NotAllowedError":
    case "SecurityError":
      return `${label}: libere o acesso nas permissões deste site e do sistema.`;
    case "NotFoundError":
    case "OverconstrainedError":
      return `${label}: dispositivo não encontrado. Escolha outro ou use o dispositivo padrão.`;
    case "NotReadableError":
    case "AbortError":
      return `${label}: o navegador não conseguiu usar o dispositivo. Feche outros apps ou abas que possam estar usando-o e tente de novo.`;
    default:
      return `${label}: falha ao iniciar. Confira o dispositivo selecionado e tente novamente.`;
  }
}

const events = [
  RoomEvent.ConnectionStateChanged, RoomEvent.ParticipantConnected, RoomEvent.ParticipantDisconnected,
  RoomEvent.TrackSubscribed, RoomEvent.TrackUnsubscribed, RoomEvent.TrackMuted, RoomEvent.TrackUnmuted,
  RoomEvent.LocalTrackPublished, RoomEvent.LocalTrackUnpublished, RoomEvent.ActiveSpeakersChanged,
  RoomEvent.AudioPlaybackStatusChanged, RoomEvent.ActiveDeviceChanged,
] as const;

export function useMedia(key: string | null, ticket: () => Promise<MediaTicket>, settings?: Devices, publish = false) {
  const initial = useRef({ ticket, settings, publish });
  useEffect(() => { initial.current = { ticket, settings, publish }; }, [ticket, settings, publish]);
  const [room, setRoom] = useState<Room | null>(null);
  const [revision, setRevision] = useState(0);
  const [resolution, setResolution] = useState<MediaTicket["video"]>();
  const [error, setError] = useState("");
  const [deviceIssues, setDeviceIssues] = useState<Partial<Record<InputKind, string>>>({});
  const [retry, reconnect] = useState(0);
  const clearDeviceIssue = (kind: InputKind) => setDeviceIssues(issues => ({ ...issues, [kind]: undefined }));
  useEffect(() => {
    if (!key) return;
    let alive = true;
    const options = initial.current;
    const client = new Room({ adaptiveStream: true, dynacast: true, audioCaptureDefaults });
    const notify = () => { if (alive) setRevision(v => v + 1); };
    const disconnected = () => { if (alive) setError("A conexão com a sala foi encerrada."); };
    for (const event of events) client.on(event, notify);
    client.on(RoomEvent.Disconnected, disconnected);
    async function connect() {
      try {
        setError("");
        setDeviceIssues({});
        setRoom(client);
        const { url, token, video } = await options.ticket();
        if (!alive) return;
        setResolution(video);
        await client.connect(url, token);
        if (!alive) { await client.disconnect(); return; }
        if (options.publish) {
          const inputs = [
            ["camera", () => client.localParticipant.setCameraEnabled(true, { deviceId: options.settings?.video, resolution: video }), options.settings?.cameraEnabled],
            ["microphone", () => client.localParticipant.setMicrophoneEnabled(true, { ...audioCaptureDefaults, deviceId: options.settings?.audio }), options.settings?.microphoneEnabled],
          ] as const;
          for (const [kind, start, enabled] of inputs) {
            if (!alive) break;
            if (enabled !== true) continue;
            try { await start(); }
            catch (reason) { if (alive) setDeviceIssues(issues => ({ ...issues, [kind]: captureError(kind, reason) })); }
          }
        }
      } catch (reason) { if (alive) setError(message(reason)); }
    }
    void connect();
    return () => {
      alive = false;
      for (const event of events) client.off(event, notify);
      client.off(RoomEvent.Disconnected, disconnected);
      void client.disconnect();
      setRoom(current => current === client ? null : current);
    };
  }, [key, retry]);
  return { room: key ? room : null, error: key ? error : "", resolution, deviceIssues, clearDeviceIssue, revision, retry: () => reconnect(n => n + 1) };
}

export function getParticipant(room: Room | null, identity?: string) {
  if (!room || !identity) return undefined;
  return room.localParticipant.identity === identity ? room.localParticipant : room.remoteParticipants.get(identity);
}
export function videoTrack(room: Room | null, identity?: string, source = Track.Source.Camera) {
  const publication = getParticipant(room, identity)?.getTrackPublication(source);
  return publication && !publication.isMuted ? publication.videoTrack : undefined;
}
export function TrackVideo({ track, stream, style, onPlaying }: {
  track?: VideoTrack; stream?: MediaStream; style?: React.CSSProperties; onPlaying?: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (track) {
      track.attach(element);
      // LiveKit may replace track attachment attributes.
      element.muted = true;
      return () => { track.detach(element); };
    }
    element.srcObject = stream ?? null;
    if (stream) void element.play().catch(() => undefined);
    return () => { element.srcObject = null; };
  }, [track, stream]);
  return <video ref={ref} autoPlay playsInline muted style={style} onPlaying={onPlaying} />;
}

function AudioTrack({ track, volume, kind }: { track: RemoteAudioTrack; volume: number; kind: "music" | "voice" }) {
  const ref = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    const audio = ref.current;
    if (!audio) return;
    track.attach(audio);
    return () => { track.detach(audio); };
  }, [track]);
  useEffect(() => { track.setVolume(volume); }, [track, volume]);
  return <audio ref={ref} autoPlay data-audio-kind={kind} />;
}
export function RoomAudio({ room, volume = 1, musicVolume = 1, volumes = {} }: {
  room: Room | null; volume?: number; musicVolume?: number; volumes?: Record<string, number>;
}) {
  const t = useTranslation();
  if (!room) return null;
  return <>
    {[...room.remoteParticipants.values()].flatMap(participant => [...participant.audioTrackPublications.values()].map(p => {
      if (!(p.audioTrack instanceof RemoteAudioTrack)) return null;
      const music = participant.identity === "host" && p.trackName === musicTrackName;
      return <AudioTrack key={p.trackSid} track={p.audioTrack} kind={music ? "music" : "voice"}
        volume={music ? musicVolume : (volumes[participant.identity] ?? 1) * volume} />;
    }))}
    {room.state === ConnectionState.Connected && !room.canPlaybackAudio && <button className="audio-unlock" onClick={() => void room.startAudio().catch(() => undefined)}><Headphones size={16} />{t(" Ativar áudio")}</button>}
  </>;
}

export function ParticipantSignal({ participant }: { participant?: Participant }) {
  const t = useTranslation();
  return <span className="participant-signal" aria-label={participant?.isSpeaking ? t("Falando") : undefined}>
    {participant?.isSpeaking && <AudioLines size={16} className="speaking" />}
    {participant?.isMicrophoneEnabled ? <Mic size={16} aria-label={t("Microfone ligado")} /> : <MicOff size={16} aria-label={t("Microfone desligado")} />}
    {participant?.isCameraEnabled ? <Camera size={16} aria-label={t("Câmera ligada")} /> : <CameraOff size={16} aria-label={t("Câmera desligada")} />}
  </span>;
}

export function DevicesPanel({ room, onError, onSwitch }: {
  room: Room | null; onError: (error: string) => void;
  onSwitch?: (kind: "videoinput" | "audioinput", value: string) => void;
}) {
  const t = useTranslation();
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!media) return;
    const update = () => void media.enumerateDevices().then(setDevices).catch(() => undefined);
    update();
    media.addEventListener("devicechange", update);
    return () => media.removeEventListener("devicechange", update);
  }, []);
  return <div className="device-selects">{(["videoinput", "audioinput"] as const).map(kind =>
    <label key={kind}>{kind === "videoinput" ? t("Câmera") : t("Microfone")}
      <select defaultValue={room?.getActiveDevice(kind) || "default"} disabled={!room} onChange={e => {
        const value = e.target.value;
        void room?.switchActiveDevice(kind, value).then(() => onSwitch?.(kind, value)).catch(error => onError(captureError(kind === "videoinput" ? "camera" : "microphone", error)));
      }}>
        <option value="default">{t("Dispositivo padrão")}</option>
        {devices.filter(d => d.kind === kind && d.deviceId && d.deviceId !== "default").map((d, i) => <option key={d.deviceId} value={d.deviceId}>{d.label || (kind === "videoinput" ? t("Câmera ") : t("Microfone ")) + (i + 1)}</option>)}
      </select>
    </label>
  )}</div>;
}
export function Volume({ value, onChange, label = "Volume" }: { value: number; onChange: (value: number) => void; label?: string }) {
  return <label className="volume" title={label}><Volume2 size={16} /><input type="range" min={0} max={1} step={.01} value={value} onChange={e => onChange(+e.target.value)} aria-label={label} /></label>;
}
