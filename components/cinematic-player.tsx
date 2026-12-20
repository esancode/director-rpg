"use client";

import { Maximize, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { cinematicMusicElapsed, cinematicMusicPosition, cinematicPosition, loopPosition, mediaFade, playsCinematicMusic, type PublicCinematicPlayback } from "@/lib/cinematics";
import { fullscreen } from "@/lib/client";
import { useTranslation } from "./language";

export type MediaStatus = "loading" | "ready" | "error";
export function cinematicTime(ms: number) {
  const seconds = Math.floor(Math.max(0, ms) / 1000);
  return Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
}

function synchronize(element: HTMLMediaElement, seconds: number, playing: boolean, force: boolean) {
  if (element.readyState < 1 || element.seeking) return;
  const target = Math.min(seconds, Math.max(0, element.duration - .025));
  if (!Number.isFinite(target)) return;
  const drift = target - element.currentTime;
  if ((force && Math.abs(drift) > .06) || Math.abs(drift) > (playing ? .65 : .06)) {
    element.currentTime = target;
    element.playbackRate = 1;
  } else {
    element.playbackRate = playing && Math.abs(drift) > .14 ? (drift > 0 ? 1.05 : .95) : 1;
  }
  if (!playing || seconds >= element.duration) element.pause();
}

export function CinematicPlayer({ state, videoSrc, musicSrc, now, voiceVolume = 1, musicVolume = 1,
  background, children, onPosition, onStatus, clean = false }: {
  state: PublicCinematicPlayback; videoSrc?: string; musicSrc?: string; now: () => number;
  voiceVolume?: number; musicVolume?: number; background?: ReactNode; clean?: boolean;
  children?: (time: number) => ReactNode; onPosition?: (time: number, ended: boolean) => void;
  onStatus?: (status: MediaStatus) => void;
}) {
  const t = useTranslation();
  const video = useRef<HTMLVideoElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const [time, setTime] = useState(0);
  const [retry, setRetry] = useState(0);
  const [blocked, setBlocked] = useState(false);
  const [videoStatus, setVideoStatus] = useState<MediaStatus>("loading");
  const [audioStatus, setAudioStatus] = useState<MediaStatus>("loading");
  const tick = useRef(onPosition);
  const visible = state.status !== "loading";
  const exit = state.exit;
  const status = videoSrc === "" || musicSrc === "" || videoStatus === "error" || (musicSrc && audioStatus === "error") ? "error"
    : videoStatus === "ready" && (!state.musicAssetId || audioStatus === "ready") ? "ready" : "loading";

  useEffect(() => { tick.current = onPosition; }, [onPosition]);
  useEffect(() => {
    const elements = [video.current, audio.current];
    return () => {
      for (const element of elements) {
        element?.pause();
        queueMicrotask(() => {
          if (element && !element.isConnected) { element.removeAttribute("src"); element.load(); }
        });
      }
    };
  }, [musicSrc, videoSrc]);
  useEffect(() => {
    if (frame.current) frame.current.style.animationDelay = exit ? exit.startsAt - now() + "ms" : "";
  }, [exit, now]);
  useEffect(() => { onStatus?.(status); }, [onStatus, status]);
  useEffect(() => {
    let alive = true;
    let force = true;
    let frameTime = -1;
    let playPending = false, musicPending = false, autoplayBlocked = false;
    function sync() {
      const picture = video.current;
      if (!picture || !visible) return;
      const clock = now();
      const position = cinematicPosition(state, clock);
      const playing = state.status === "playing" && clock >= state.serverTimestampMs && position < state.durationMs;
      synchronize(picture, position / 1000, playing, force);
      const fade = mediaFade(position, state.durationMs, state.fadeInMs, state.fadeOutMs);
      picture.volume = state.videoVolume * voiceVolume * fade;
      if (playing && picture.paused && picture.readyState >= 2 && !playPending) {
        playPending = true;
        void picture.play().catch(error => {
          if (!alive || error?.name !== "NotAllowedError") return;
          if (state.videoVolume > 0) { autoplayBlocked = true; setBlocked(true); }
          picture.muted = true;
          return picture.play().catch(() => undefined);
        }).finally(() => { playPending = false; });
      }
      const music = audio.current;
      if (music) {
        const musicPlays = playsCinematicMusic(state, clock);
        const elapsed = cinematicMusicPosition(state, clock) / 1000;
        const musicTime = state.musicLoop ? loopPosition(elapsed, music.duration) : elapsed;
        synchronize(music, musicTime, musicPlays, force);
        const loopFade = state.musicLoop && Number.isFinite(music.duration)
          ? mediaFade(musicTime, music.duration, Math.min(state.fadeInMs / 1000, music.duration / 2),
            Math.min(state.fadeOutMs / 1000, music.duration / 2)) : 1;
        const musicFade = state.musicLoop ? mediaFade(cinematicMusicElapsed(state, clock), Infinity, state.fadeInMs, 0) : fade;
        music.volume = state.musicMuted ? 0 : state.musicVolume * musicVolume * musicFade * loopFade;
        if (musicPlays && music.paused && music.readyState >= 2 && musicTime < music.duration && !musicPending && !autoplayBlocked) {
          musicPending = true;
          void music.play().catch(error => {
            if (alive && error?.name === "NotAllowedError") { autoplayBlocked = true; setBlocked(true); }
          }).finally(() => { musicPending = false; });
        }
      }
      force = false;
    }
    function observe() {
      const picture = video.current;
      if (!picture || !visible) return;
      const position = Math.round(picture.currentTime * 1000);
      if (position !== frameTime) { frameTime = position; setTime(position); }
      tick.current?.(position, picture.ended || (state.status === "playing" && cinematicPosition(state, now()) >= state.durationMs));
    }
    function refresh() { force = true; sync(); observe(); }
    const picture = video.current;
    const music = audio.current;
    picture?.addEventListener("loadeddata", refresh);
    picture?.addEventListener("seeked", observe);
    picture?.addEventListener("ended", observe);
    music?.addEventListener("loadeddata", refresh);
    document.addEventListener("visibilitychange", refresh);
    const synchronization = window.setInterval(sync, 230);
    const observer = window.setInterval(observe, 80);
    sync();
    return () => {
      alive = false;
      clearInterval(synchronization); clearInterval(observer);
      picture?.removeEventListener("loadeddata", refresh);
      picture?.removeEventListener("seeked", observe);
      picture?.removeEventListener("ended", observe);
      music?.removeEventListener("loadeddata", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [musicSrc, musicVolume, now, retry, state, videoSrc, visible, voiceVolume]);

  function unlock() {
    const picture = video.current;
    const music = audio.current;
    if (picture) picture.muted = false;
    const clock = now();
    const playing = state.status === "playing" && clock >= state.serverTimestampMs;
    if (playing) void picture?.play().catch(() => setBlocked(true));
    if (playsCinematicMusic(state, clock)) {
      void music?.play().catch(() => setBlocked(true));
    }
    setBlocked(false);
    setRetry(value => value + 1);
  }
  return <div ref={frame} className={"cinema-player" + (visible ? " cinema-visible" : " cinema-preload") +
    (exit ? " cinema-exit cinema-exit-" + exit.mode : "")}
    style={exit ? { animationDuration: exit.duration + "ms" } : undefined}
    aria-hidden={!visible}>
    {background}
    <video ref={video} src={videoSrc || undefined} preload="auto" playsInline disablePictureInPicture
      onCanPlay={() => setVideoStatus("ready")} onWaiting={() => setVideoStatus("loading")} onError={() => setVideoStatus("error")} />
    {musicSrc && <audio ref={audio} src={musicSrc} loop={state.musicLoop} preload="auto" onCanPlay={() => setAudioStatus("ready")}
      onWaiting={() => setAudioStatus("loading")} onError={() => setAudioStatus("error")} />}
    {visible && status === "error" && <div className="cinema-feedback"><p role="alert">{t(clean ? "Mídia indisponível." : "Mídia da cinematic indisponível neste navegador.")}</p>
      <button className="btn" onClick={() => { setVideoStatus("loading"); setAudioStatus("loading"); video.current?.load(); audio.current?.load(); }}>{t("Tentar novamente")}</button></div>}
    {visible && blocked && <button className="btn cinema-audio" onClick={unlock}><Volume2 />{t("Ativar áudio")}</button>}
    {visible && clean && <button className="icon-btn cinema-expand" title={t("Tela cheia")} aria-label={t("Tela cheia")}
      onClick={() => frame.current && void fullscreen(frame.current).catch(() => undefined)}><Maximize /></button>}
    {visible && children?.(time)}
  </div>;
}
