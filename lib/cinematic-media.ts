"use client";

import { useEffect, useState } from "react";
import { confirmUpload, importImage, localFile, saveLocalFile } from "./client";
import { maxCinematicMs, videoMaxBytes } from "./cinematics";

export function cinematicMediaUrl(asset: string, music = false, access?: { query: string; playbackId: string }) {
  const query = access ? access.query + "&playback=" + encodeURIComponent(access.playbackId) + "&" : "?";
  return "/api/cinematics" + query + "kind=" + (music ? "music" : "video") + "&asset=" + encodeURIComponent(asset);
}

export function useCinematicAsset(asset: string | undefined, hosted: boolean, music = false) {
  const [local, setLocal] = useState<{ asset: string; url: string }>();
  useEffect(() => {
    if (hosted || !asset) return;
    let alive = true;
    let url = "";
    localFile(asset).then(blob => {
      if (!alive) return;
      url = blob ? URL.createObjectURL(blob) : "";
      setLocal({ asset, url });
    }).catch(() => { if (alive) setLocal({ asset, url: "" }); });
    return () => { alive = false; if (url) URL.revokeObjectURL(url); };
  }, [asset, hosted]);
  return asset ? hosted ? cinematicMediaUrl(asset, music) : local?.asset === asset ? local?.url : undefined : undefined;
}

async function storeVideo(asset: string, blob: Blob, hosted: boolean) {
  if (!hosted) { await saveLocalFile(asset, blob); return; }
  const response = await fetch("/api/cinematics", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ asset, size: blob.size }),
  });
  const ticket = await response.json();
  if (!response.ok) throw new Error(ticket.error ?? "Não foi possível enviar o vídeo.");
  if (ticket.exists) return;
  const body = new FormData();
  body.append("cacheControl", "120");
  body.append("", blob, asset);
  const upload = await fetch(ticket.upload, { method: "PUT", body });
  if (!upload.ok) throw new Error("Não foi possível enviar o vídeo.");
  await confirmUpload("/api/cinematics", ticket.uploadId);
}

async function inspectVideo(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  try {
    return await new Promise<{ durationMs: number; thumbnail: Blob | null }>((resolve, reject) => {
      const timer = window.setTimeout(() => finish(), 15000);
      function finish(result?: { durationMs: number; thumbnail: Blob | null }) {
        clearTimeout(timer);
        video.onerror = video.onloadeddata = null;
        if (result) resolve(result);
        else reject(new Error("Seu navegador não conseguiu decodificar este vídeo."));
      }
      video.onerror = () => finish();
      video.onloadeddata = () => {
        const durationMs = Math.round(video.duration * 1000);
        if (!video.videoWidth || !video.videoHeight || !Number.isFinite(durationMs) || durationMs < 1 || durationMs > maxCinematicMs) {
          finish(); return;
        }
        const canvas = document.createElement("canvas");
        const scale = Math.min(1, 480 / Math.max(video.videoWidth, video.videoHeight));
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext("2d");
        context?.drawImage(video, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(thumbnail => finish({ durationMs, thumbnail }), "image/webp", .82);
      };
      video.src = url;
    });
  } finally {
    video.removeAttribute("src");
    video.load();
    URL.revokeObjectURL(url);
  }
}

export async function importCinematicVideo(file: File, hosted: boolean, saveThumbnail = true) {
  const ext = /\.(mp4|webm)$/i.exec(file.name)?.[1].toLowerCase();
  if (!ext || file.size < 1 || file.size > videoMaxBytes) throw new Error("Importe um vídeo MP4 ou WebM de até 50 MB.");
  const blob = file.slice(0, file.size, "video/" + ext);
  const { durationMs, thumbnail } = await inspectVideo(blob);
  const hash = await crypto.subtle.digest("SHA-256", await blob.arrayBuffer());
  const videoAssetId = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("") + "." + ext;
  await storeVideo(videoAssetId, blob, hosted);
  const thumbnailAssetId = thumbnail && saveThumbnail ? await importImage(new File([thumbnail], "frame.webp", { type: thumbnail.type }), hosted)
    .then(image => image.name).catch(() => undefined) : undefined;
  return { videoAssetId, thumbnailAssetId, durationMs, name: file.name.slice(0, -(ext.length + 1)).slice(0, 100) };
}
