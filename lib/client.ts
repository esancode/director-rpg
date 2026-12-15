"use client";

import { create } from "zustand";
import { assetNames, campaignList, id, type Studio } from "./model";

export type AssetSource = (name: string) => string;
export type MediaTicket = { token: string; url: string; identity: string; video?: { width: number; height: number; frameRate: number } };
export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export function message(error: unknown) {
  return error instanceof Error ? error.message : "A operação não pôde ser concluída.";
}

export async function account(command: Record<string, unknown>) {
  const response = await fetch("/api/auth", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command) });
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, result?.error ?? "Acesso indisponível. Tente novamente.");
  return result as { checkEmail?: boolean };
}
let refresh: Promise<boolean> | undefined;
export function refreshAccount() {
  refresh ??= account({ action: "refresh" }).then(() => true, () => false).finally(() => { refresh = undefined; });
  return refresh;
}
export async function api<T>(command?: { action: string } & Record<string, unknown>, query = ""): Promise<T> {
  const request = () => fetch("/api/director" + query, command ? {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(command),
  } : { cache: "no-store" });
  let response = await request();
  const isGuest = new URLSearchParams(query).has("session") ||
    (command && ["guestToken", "guestCameraMirror", "apply", "leave", "masterAccess"].includes(command.action as string));
  if (response.status === 401 && !isGuest && await refreshAccount()) response = await request();
  const result = await response.json().catch(() => null);
  if (!response.ok || !result) throw new ApiError(response.status, result?.error ?? "Servidor indisponível. Tente novamente.");
  return result as T;
}
export const hostAsset: AssetSource = name => "/api/assets?name=" + encodeURIComponent(name);
const imageExtensions: Record<string, string> = { "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp" };
export type ImageInspection = { width: number; height: number; transparent: boolean };
export type AlphaMask = { width: number; height: number; ratio: number; pixels: Uint8Array };

function imageExtension(file: File) {
  const extension = imageExtensions[file.type];
  if (!extension || file.size > 20 * 1024 * 1024) throw new Error("Use PNG, JPG ou WebP de até 20 MB.");
  return extension;
}

function sampleImage(bitmap: ImageBitmap) {
  const scale = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d", { willReadFrequently: true });
  if (!context) return null;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return context.getImageData(0, 0, canvas.width, canvas.height);
}

export async function inspectImage(file: File, detectTransparency = true): Promise<ImageInspection> {
  const extension = imageExtension(file);
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error("Não foi possível abrir essa imagem."); });
  try {
    const { width, height } = bitmap;
    if (width > 12000 || height > 12000 || width * height > 32_000_000) throw new Error("A imagem excede 12.000 pixels por lado ou 32 megapixels.");
    const sample = detectTransparency && extension !== "jpg" ? sampleImage(bitmap) : null;
    const transparent = sample?.data.some((value, index) => index % 4 === 3 && value < 255) ?? false;
    return { width, height, transparent };
  } finally { bitmap.close(); }
}

export async function confirmUpload(route: string, uploadId: string) {
  const result = await fetch(route, {
    method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ uploadId }),
  });
  const body = await result.json().catch(() => null);
  if (!result.ok || !body?.name) throw new Error(body?.error ?? "Não foi possível validar o arquivo enviado.");
  return body.name as string;
}

export async function readAlphaMask(src: string, signal: AbortSignal): Promise<AlphaMask | null> {
  const response = await fetch(src, { signal }).catch(error => {
    if (signal.aborted || !src.startsWith("/api/assets?")) throw error;
    return fetch(src + "&editorSource=1", { signal });
  });
  if (!response.ok) return null;
  const bitmap = await createImageBitmap(await response.blob());
  try {
    const sample = sampleImage(bitmap);
    if (!sample) return null;
    const pixels = new Uint8Array(sample.width * sample.height);
    for (let i = 0; i < pixels.length; i++) pixels[i] = sample.data[i * 4 + 3];
    return { width: sample.width, height: sample.height, ratio: bitmap.width / bitmap.height, pixels };
  } finally { bitmap.close(); }
}

export async function importImage(file: File, hosted: boolean, inspected?: ImageInspection) {
  const extension = imageExtension(file);
  const { width, height } = inspected ?? await inspectImage(file, false);
  let name = id() + "." + extension;
  if (hosted) {
    const request = await fetch("/api/assets", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: file.type, size: file.size }),
    });
    const response = await request.json().catch(() => null);
    if (!request.ok || !response) throw new Error(response?.error ?? "Não foi possível iniciar o envio da imagem.");
    const body = new FormData();
    body.append("cacheControl", "120");
    body.append("", file);
    const upload = await fetch(response.upload, { method: "PUT", body });
    if (!upload.ok) throw new Error("Não foi possível enviar a imagem ao Supabase Storage.");
    name = await confirmUpload("/api/assets", response.uploadId);
  } else {
    await assetOperation("readwrite", store => store.put(file, name));
    localUrls.set(name, URL.createObjectURL(file));
  }
  return { name, width, height };
}

const localUrls = new Map<string, string>();
export const localAsset: AssetSource = name => localUrls.get(name) ?? "";
export const localFile = (name: string) => assetOperation<Blob | undefined>("readonly", store => store.get(name));
export const saveLocalFile = (name: string, blob: Blob) => assetOperation("readwrite", store => store.put(blob, name));
export const deleteLocalFile = (name: string) => assetOperation("readwrite", store => store.delete(name));
function assetOperation<T>(mode: IDBTransactionMode, operation: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const open = indexedDB.open("director-rpg", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("assets");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction("assets", mode);
      const request = operation(tx.objectStore("assets"));
      tx.oncomplete = () => { open.result.close(); resolve(request.result); };
      tx.onerror = tx.onabort = () => { open.result.close(); reject(tx.error ?? request.error); };
    };
  });
}
export async function restoreAssets(studio: Studio) {
  const assets = new Set(campaignList(studio).flatMap(campaign => [
    ...campaign.overlays.flatMap(overlay => [...assetNames(overlay)]), ...(campaign.emblem ? [campaign.emblem] : []),
    ...campaign.cinematics?.flatMap(item => item.thumbnailAssetId ? [item.thumbnailAssetId] : []) ?? [],
  ]));
  await Promise.all([...assets].filter(name => !localUrls.has(name)).map(async name => {
    const file = await assetOperation<Blob | undefined>("readonly", store => store.get(name));
    if (file) localUrls.set(name, URL.createObjectURL(file));
  }));
}
export const storageKey = "director-rpg-studio-v1";
export const useStudio = create<{ studio: Studio | null; setStudio: (studio: Studio | null) => void }>(set => ({
  studio: null, setStudio: studio => set({ studio }),
}));
export async function fullscreen(element: HTMLElement) {
  if (document.fullscreenElement) await document.exitFullscreen();
  else if (element.requestFullscreen) await element.requestFullscreen();
}
export async function copy(value: string) {
  if (navigator.clipboard && window.isSecureContext) {
    try { await navigator.clipboard.writeText(value); return; }
    catch { /* Fall back when the browser requires a focused, selectable field. */ }
  }
  const field = document.createElement("textarea");
  field.value = value;
  Object.assign(field.style, { position: "fixed", opacity: "0" });
  (document.querySelector("dialog[open]") ?? document.body).append(field);
  field.select();
  const copied = document.execCommand("copy");
  field.remove();
  if (!copied) throw new Error("Seu navegador não permitiu copiar o link.");
}
