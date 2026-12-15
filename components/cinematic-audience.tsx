"use client";

import { ConnectionState, RoomEvent, type Room } from "livekit-client";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { cinematicMediaUrl } from "@/lib/cinematic-media";
import type { PublicCinematicPlayback } from "@/lib/cinematics";
import { CinematicPlayer, type MediaStatus } from "./cinematic-player";

export function CinematicAudience({ playback, query, room, now, voice, music, background, onShowing }: {
  playback: PublicCinematicPlayback; query: string; room: Room | null; now: () => number;
  voice: number; music: number; background: ReactNode; onShowing: (show: boolean) => void;
}) {
  const [hostMissing, setHostMissing] = useState(false);
  const [connectedOnce, setConnectedOnce] = useState(false);
  const [released, setReleased] = useState(false);
  const current = useRef<MediaStatus>("loading");
  const pending = useRef(0);
  const access = { query, playbackId: playback.playbackId };
  const src = cinematicMediaUrl(playback.videoAssetId, false, access);
  const soundtrack = playback.musicAssetId ? cinematicMediaUrl(playback.musicAssetId, true, access) : undefined;
  const send = useCallback((status: MediaStatus) => {
    current.current = status;
    if (!room || room.state !== ConnectionState.Connected) return;
    clearTimeout(pending.current);
    pending.current = window.setTimeout(() => {
      const params = new URLSearchParams(query);
      void fetch("/api/cinematics", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session: params.get("session"), invite: params.get("invite"), playbackId: playback.playbackId, status }),
      }).catch(() => undefined);
    }, 200);
  }, [playback.playbackId, query, room]);
  useEffect(() => {
    if (!room) return;
    let timeout = 0;
    const checkHost = () => {
      clearTimeout(timeout);
      if (room.state === ConnectionState.Connected) setConnectedOnce(true);
      if (room.remoteParticipants.has("host")) {
        setHostMissing(false);
        send(current.current);
      } else timeout = window.setTimeout(() => setHostMissing(true), 8500);
    };
    const initial = window.setTimeout(checkHost, 0);
    room.on(RoomEvent.ParticipantConnected, checkHost);
    room.on(RoomEvent.ParticipantDisconnected, checkHost);
    room.on(RoomEvent.Connected, checkHost);
    room.on(RoomEvent.Reconnected, checkHost);
    room.on(RoomEvent.Disconnected, checkHost);
    return () => {
      clearTimeout(initial); clearTimeout(timeout); clearTimeout(pending.current);
      room.off(RoomEvent.ParticipantConnected, checkHost);
      room.off(RoomEvent.ParticipantDisconnected, checkHost);
      room.off(RoomEvent.Connected, checkHost);
      room.off(RoomEvent.Reconnected, checkHost);
      room.off(RoomEvent.Disconnected, checkHost);
    };
  }, [room, send]);
  useEffect(() => {
    if (!playback.exit) return;
    const timer = window.setTimeout(() => setReleased(true),
      Math.max(0, playback.exit.startsAt + playback.exit.duration - now()));
    return () => clearTimeout(timer);
  }, [now, playback.exit]);
  const visible = !!room && connectedOnce && !hostMissing && !released && playback.status !== "loading";
  useEffect(() => { onShowing(visible); return () => onShowing(false); }, [onShowing, visible]);
  if (!room || !connectedOnce || hostMissing || released) return null;
  return <CinematicPlayer state={playback} videoSrc={src} musicSrc={soundtrack} now={now} clean
    voiceVolume={voice} musicVolume={music} background={visible ? background : undefined} onStatus={send} />;
}
