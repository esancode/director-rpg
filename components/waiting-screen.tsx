"use client";

import { Camera, Clock3, Volume2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { loopPosition, mediaFade } from "@/lib/cinematics";
import type { PublicWaiting } from "@/lib/intermission";
import { useTranslation } from "./language";
import { Modal } from "./modal";

export function WaitingView({ waiting, query, now, volume, deviceTest }: {
  waiting: PublicWaiting; query: string; now: () => number; volume: number; deviceTest: ReactNode;
}) {
  const t = useTranslation();
  const [testing, setTesting] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const level = useRef(volume);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const musicAsset = waiting.music?.asset;
  const musicVolume = waiting.music?.volume ?? 1;
  const video = useRef<HTMLVideoElement>(null);
  const mediaUrl = (kind: string, asset: string) =>
    "/api/cinematics" + query + "&waiting=1&kind=" + kind + "&asset=" + encodeURIComponent(asset);
  const audioSrc = musicAsset ? mediaUrl("music", musicAsset) : null;
  const src = waiting.media ? mediaUrl(waiting.media.kind, waiting.media.asset) : undefined;
  const startedAt = waiting.startedAt;
  useEffect(() => { level.current = volume; }, [volume]);
  useEffect(() => {
    if (!audioSrc) return;
    let active = true;
    const audio = new Audio(audioSrc);
    audioRef.current = audio;
    audio.loop = true;
    audio.volume = 0;
    const joinedAt = Date.now();
    function align() {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        audio.currentTime = loopPosition(Math.max(0, now() - startedAt) / 1000, audio.duration);
      }
    }
    function start() {
      align();
      void audio.play().catch(error => { if (active && error?.name === "NotAllowedError") setBlocked(true); });
    }
    audio.addEventListener("loadedmetadata", start, { once: true });
    document.addEventListener("visibilitychange", align);
    const fade = window.setInterval(() => {
      if (!Number.isFinite(audio.duration)) return;
      audio.volume = level.current * musicVolume * Math.min(1, (Date.now() - joinedAt) / 350) *
        mediaFade(audio.currentTime, audio.duration, Math.min(.35, audio.duration / 2), Math.min(.45, audio.duration / 2));
    }, 45);
    return () => {
      active = false;
      audioRef.current = null;
      clearInterval(fade);
      audio.removeEventListener("loadedmetadata", start);
      document.removeEventListener("visibilitychange", align);
      const initial = audio.volume;
      const endedAt = Date.now();
      const release = () => { audio.pause(); audio.removeAttribute("src"); audio.load(); };
      if (audio.paused || !initial) { release(); return; }
      const exit = window.setInterval(() => {
        const gain = Math.max(0, 1 - (Date.now() - endedAt) / 450);
        audio.volume = initial * gain;
        if (!gain) { clearInterval(exit); release(); }
      }, 35);
    };
  }, [audioSrc, musicVolume, now, startedAt]);

  return <section className="waiting-view" aria-label={t("Tela de espera")}>
    {waiting.media?.kind === "image" &&
      // eslint-disable-next-line @next/next/no-img-element -- signed guest media
      <img src={src} alt="" />}
    {waiting.media?.kind === "video" && <video ref={video} src={src} autoPlay muted loop playsInline onLoadedMetadata={() => {
      const element = video.current;
      if (element) element.currentTime = loopPosition(Math.max(0, now() - startedAt) / 1000, element.duration);
    }} />}
    <div className="waiting-badge" role="status"><Clock3 size={16} />{t("Campanha em pausa")}</div>
    <div className="waiting-actions">
      {blocked && <button className="btn" onClick={() => {
        void audioRef.current?.play().then(() => setBlocked(false)).catch(() => undefined);
      }}><Volume2 />{t("Ativar áudio")}</button>}
      <button className="btn" onClick={() => setTesting(true)}><Camera />{t("Testar câmera e microfone")}</button>
    </div>
    {testing && <Modal title={t("Testar câmera e microfone")} onClose={() => setTesting(false)}>{deviceTest}</Modal>}
  </section>;
}
