"use client";

import { AudioPresets, ConnectionState, RoomEvent, Track, type Room } from "livekit-client";
import { useEffect, useRef, useState } from "react";
import { createStore } from "zustand/vanilla";
import { initialPlayback, MusicEngine, type MusicHandoff } from "@/lib/music-engine";
import { loadMusic } from "@/lib/music-files";
import { musicTrackName, type MusicLibrary, type MusicTrack } from "@/lib/music-model";

function makeDirectorMusic(hosted: boolean) {
  const playback = createStore(() => initialPlayback);
  let engine: MusicEngine | undefined;
  let room: Room | null = null;
  let cancelRoomListener: (() => void) | undefined;
  let publication: { room: Room; track: MediaStreamTrack; task: Promise<void> } | undefined;
  let volume = 1;
  let attenuation = 1;
  let detached = Promise.resolve();
  function unpublish() {
    const old = publication;
    publication = undefined;
    if (old) detached = Promise.all([
      detached, old.task.then(() => old.room.localParticipant.unpublishTrack(old.track, false)).catch(() => undefined),
    ]).then(() => undefined);
  }
  async function publish(stream: MediaStream) {
    if (!hosted) return;
    if (!room || room.state !== ConnectionState.Connected) throw new Error("Aguarde a conexão da sessão para transmitir a música.");
    const track = stream.getAudioTracks()[0];
    if (!track) throw new Error("Não foi possível criar a trilha musical.");
    if (publication?.track === track && publication.room === room) return publication.task;
    unpublish();
    const destination = room;
    const task = detached.then(() => {
      if (room !== destination || track.readyState !== "live") throw new Error("Sessão encerrada.");
      return destination.localParticipant.publishTrack(track, {
        name: musicTrackName, source: Track.Source.Unknown, audioPreset: AudioPresets.musicStereo,
        forceStereo: true, dtx: false, red: false,
      });
    }).then(() => undefined).catch(() => {
      if (publication?.task === task) publication = undefined;
      throw new Error("O LiveKit não conseguiu publicar a trilha musical. Tente novamente.");
    });
    publication = { room: destination, track, task };
    return task;
  }
  function player() {
    engine ??= new MusicEngine((track, signal) => loadMusic(track, hosted, signal), state => {
      playback.setState(state, true);
      if (!state.current && !state.loading && !state.outgoing.length) unpublish();
    });
    return engine;
  }
  return {
    playback,
    play: (track: MusicTrack, fade: number, handoff?: MusicHandoff) => player().play(track, fade, publish, handoff),
    pause: () => engine?.pause(),
    seek: (seconds: number) => engine?.seek(seconds),
    resume: () => engine?.resume(),
    stop: (fade: number) => engine?.stop(fade),
    setVolume: (value: number) => { volume = value; player().setVolume(volume * attenuation); },
    setAttenuation: (value: number) => { attenuation = value; engine?.setVolume(volume * attenuation); },
    setTrack: (track: MusicTrack) => engine?.setTrack(track),
    setRoom: (next: Room | null) => {
      if (room === next) return;
      cancelRoomListener?.();
      cancelRoomListener = undefined;
      unpublish();
      room = next;
      const state = playback.getState();
      if (next && engine?.stream && (state.current || state.outgoing.length)) {
        const connect = () => {
          if (room !== next || !engine?.stream || next.state !== ConnectionState.Connected) return;
          void publish(engine.stream).catch(error => playback.setState({ error: error.message }));
        };
        if (next.state === ConnectionState.Connected) connect();
        else {
          const listener = () => { next.off(RoomEvent.Connected, listener); connect(); };
          next.on(RoomEvent.Connected, listener);
          cancelRoomListener = () => { next.off(RoomEvent.Connected, listener); };
        }
      }
    },
    clear: () => {
      unpublish();
      engine?.dispose();
      engine = undefined;
      playback.setState(initialPlayback, true);
    },
  };
}

export type DirectorMusic = ReturnType<typeof makeDirectorMusic>;

export function useDirectorMusic(hosted: boolean, session: string | null, room: Room | null, library: MusicLibrary) {
  const [music] = useState(() => makeDirectorMusic(hosted));
  const synced = useRef<{ session: string | null; library: MusicLibrary } | null>(null);
  useEffect(() => () => music.clear(), [music, session]);
  useEffect(() => { music.setRoom(room); return () => music.setRoom(null); }, [music, room]);
  useEffect(() => {
    const previous = synced.current?.session === session ? synced.current.library : null;
    if (previous?.volume !== library.volume) music.setVolume(library.volume);
    const priorTracks = new Map(previous?.tracks.map(track => [track.id, track]));
    for (const track of library.tracks) {
      const old = priorTracks.get(track.id);
      if (!old || old.volume !== track.volume || old.repeat !== track.repeat || old.name !== track.name) music.setTrack(track);
    }
    synced.current = { session, library };
  }, [music, library, session]);
  return music;
}
