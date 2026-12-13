"use client";

/* eslint-disable @next/next/no-img-element -- provider thumbnails use their original URL */
import { Link2, Music2, Upload } from "lucide-react";
import { useEffect, useEffectEvent, useState } from "react";
import { message } from "@/lib/client";
import { importAudioLink, musicMetadata, storeMusic } from "@/lib/music-files";
import { parseMusicLink, type MusicCommand, type MusicSource, type MusicTrack } from "@/lib/music-model";
import type { Studio } from "@/lib/model";
import { Modal } from "./modal";
import { useTranslation } from "@/components/language";

const audioAccept = ".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg";
type AudioFile = Awaited<ReturnType<typeof musicMetadata>>;
type YouTubeMetadata = { title: string; duration: number | null; thumbnail?: string; restricted?: boolean };
type Preview = { name: string; duration: number | null; source?: MusicSource; file?: AudioFile; youtube?: YouTubeMetadata };
type Lookup = { input: string; previews: Preview[]; error?: string };

async function youtubeMetadata(id: string, signal: AbortSignal): Promise<YouTubeMetadata> {
  const response = await fetch("/api/music/youtube?id=" + encodeURIComponent(id), { signal });
  const data = await response.json().catch(() => null);
  if (!response.ok || !data?.title) throw new Error(data?.error ?? "Não foi possível consultar o YouTube.");
  return data;
}

export function musicTime(seconds: number | null) {
  return seconds === null ? "Duração indisponível" : Math.floor(seconds / 60) + ":" + String(Math.floor(seconds % 60)).padStart(2, "0");
}

function AudioPreview({ blob }: { blob: Blob }) {
  const t = useTranslation();
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    const url = URL.createObjectURL(blob);
    const timer = window.setTimeout(() => setUrl(url), 0);
    return () => { window.clearTimeout(timer); URL.revokeObjectURL(url); };
  }, [blob]);
  return <audio controls preload="none" src={url} aria-label={t("Ouvir prévia no navegador")} />;
}

export function MusicImport({ track, tracks, hosted, onChange, onClose, onSaved }: {
  track?: MusicTrack; tracks: MusicTrack[]; hosted: boolean;
  onChange: (command: MusicCommand) => Promise<Studio>; onClose: () => void; onSaved: (message: string) => void;
}) {
  const t = useTranslation();
  const [mode, setMode] = useState<"file" | "link">("file");
  const [input, setInput] = useState("");
  const [lookup, setLookup] = useState<Lookup>();
  const [files, setFiles] = useState<Preview[]>([]);
  const [names, setNames] = useState<Record<number, string>>({});
  const [volume, setVolume] = useState(track?.volume ?? .8);
  const [repeat, setRepeat] = useState(track?.repeat ?? false);
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [error, setError] = useState("");
  const existingSource = track?.source?.kind === "youtube" ? track.source : undefined;
  const existingVideoId = existingSource?.videoId;
  const [original, setOriginal] = useState<YouTubeMetadata>();
  const query = input.trim();
  const linkResult = lookup?.input === query ? lookup : undefined;
  const previews = mode === "file" ? files : linkResult?.previews ?? [];
  const loading = mode === "link" && !!query && !linkResult;
  const attaching = !!track && !track.asset;
  const alreadyImported = useEffectEvent((source: ReturnType<typeof parseMusicLink>) => tracks.some(item =>
    source.kind === "youtube" ? item.source?.kind === "youtube" && item.source.videoId === source.videoId
      : item.source?.kind === "audio" && item.source.url === source.url));

  useEffect(() => {
    if (!existingVideoId) return;
    const controller = new AbortController();
    void youtubeMetadata(existingVideoId, controller.signal).then(setOriginal).catch(() => undefined);
    return () => controller.abort();
  }, [existingVideoId]);

  useEffect(() => {
    if (mode !== "link" || !query) return;
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        let source: ReturnType<typeof parseMusicLink>;
        try { source = parseMusicLink(query); }
        catch (reason) { throw new Error(reason instanceof Error && reason.name !== "ZodError" ? reason.message : "Cole um link HTTPS válido."); }
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(20000)]);
        if (attaching && source.kind !== "audio") throw new Error("Cole o link direto de um arquivo MP3, WAV ou OGG autorizado.");
        if (!attaching && alreadyImported(source)) throw new Error("Este link já está na biblioteca.");
        const preview: Preview = source.kind === "youtube"
          ? await youtubeMetadata(source.videoId, signal).then(youtube => ({ name: youtube.title.slice(0, 100), duration: youtube.duration, source, youtube }))
          : await importAudioLink(source.url, signal).then(file => ({ name: file.name, duration: file.duration, source: { ...source, originalName: file.name }, file }));
        if (!controller.signal.aborted) setLookup({ input: query, previews: [preview] });
      } catch (reason) {
        if (!controller.signal.aborted) setLookup({ input: query, previews: [],
          error: reason instanceof DOMException && reason.name === "TimeoutError" ? "O servidor demorou para responder. Verifique o link e tente novamente." : message(reason) });
      }
    }, 450);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [attaching, mode, query]);

  async function chooseFiles(selected: File[]) {
    if (!selected.length) return;
    setReading(true); setError(""); setNames({}); setFiles([]);
    const accepted: Preview[] = [];
    const failed: string[] = [];
    for (const item of selected) {
      try {
        const file = await musicMetadata(item);
        if (!track && (tracks.some(item => item.asset === file.asset) || accepted.some(item => item.file?.asset === file.asset))) {
          throw new Error("Este arquivo já está na biblioteca ou na seleção.");
        }
        accepted.push({ name: file.name, duration: file.duration, file });
      } catch (reason) { failed.push(item.name + " · " + message(reason)); }
    }
    setFiles(accepted); setError(failed.join(" ")); setReading(false);
  }

  async function save() {
    if (busy || !previews.length) return;
    setBusy(true); setError("");
    let saved = 0;
    try {
      for (const [index, preview] of previews.entries()) {
        const file = preview.file;
        if (file) await storeMusic(file.asset, file.blob, hosted);
        if (track) {
          if (!file) throw new Error("Escolha um arquivo de áudio ou cole um link direto.");
          await onChange({ action: "music-attach", id: track.id, asset: file.asset, duration: file.duration,
            audioUrl: preview.source?.kind === "audio" ? preview.source.url : undefined });
        } else {
          const id = crypto.randomUUID();
          const name = (names[index] ?? preview.name).trim();
          if (!name) throw new Error("Informe o nome da faixa.");
          const studio = await onChange({ action: "music-add", track: {
            id, name, source: preview.source,
            asset: file?.asset, duration: file?.duration ?? null, volume, repeat, importedAt: Date.now(),
          } });
          if (!studio.music?.tracks.some(item => item.id === id)) throw new Error("Esta música já está na biblioteca.");
        }
        saved++;
      }
      onSaved(track ? "Faixa pronta para tocar na sessão." : saved === 1 ? "Música adicionada à biblioteca." : t("{count} músicas adicionadas à biblioteca.", { count: saved }));
    } catch (reason) {
      if (saved) {
        setFiles(previews.slice(saved).map((preview, index) => ({ ...preview, name: names[index + saved] ?? preview.name })));
        setNames({});
      }
      setError(saved ? t("{count} faixa(s) adicionada(s). {error}", { count: saved, error: t(message(reason)) }) : message(reason));
    } finally { setBusy(false); }
  }

  function switchMode(next: typeof mode) {
    setMode(next); setNames({}); setError("");
  }

  const previewError = mode === "link" ? linkResult?.error : undefined;
  return <Modal title={track?.asset ? t("Origem da faixa") : track ? t("Vincular áudio à sessão") : t("Adicionar música")} onClose={() => { if (!busy) onClose(); }}>
    {track && existingSource && <SourcePreview source={existingSource} youtube={original} name={track.name} attached={!!track.asset} />}
    {!track?.asset && <form className="music-import" onSubmit={e => { e.preventDefault(); void save(); }}>
      <div className="music-import-modes" aria-label={t("Origem da música")}>
        <button type="button" className={"btn " + (mode === "file" ? "primary" : "")} aria-pressed={mode === "file"} disabled={busy || reading} onClick={() => switchMode("file")}><Upload />{t(" Importar arquivo")}</button>
        <button type="button" className={"btn " + (mode === "link" ? "primary" : "")} aria-pressed={mode === "link"} disabled={busy || reading} onClick={() => switchMode("link")}><Link2 />{t(" Importar por link")}</button>
      </div>
      {mode === "link" ? <label>{track ? t("Link direto do áudio") : t("Link da música")}<input type="url" maxLength={4096} placeholder="https://…" value={input}
        disabled={busy} onChange={e => { setInput(e.target.value); setLookup(undefined); setNames({}); setError(""); }} /></label>
        : <label className="btn file-button"><Upload />{t(" Escolher ")}{track ? t("arquivo autorizado") : t("MP3, WAV ou OGG")}
          <input type="file" accept={audioAccept} multiple={!track} disabled={busy || reading} onChange={e => {
            const selected = Array.from(e.target.files ?? []);
            e.target.value = "";
            void chooseFiles(selected);
          }} />
        </label>}
      {(loading || reading || busy) && <small role="status">{busy ? t("Salvando na biblioteca…") : t("Buscando dados da música…")}</small>}
      {previews.map((preview, index) => <div className="music-import-item" key={preview.file?.asset ?? preview.source?.url}>
        {preview.source?.kind === "youtube"
          ? <SourcePreview source={preview.source} youtube={preview.youtube} name={preview.name} preview />
          : <small>{preview.source ? t("Áudio externo") : t("Arquivo de áudio")} · {t(musicTime(preview.duration))}</small>}
        {preview.file && <AudioPreview blob={preview.file.blob} />}
        {!track && <label>{t("Nome da faixa")}<input value={names[index] ?? preview.name} required maxLength={100} disabled={busy}
          onChange={e => setNames({ ...names, [index]: e.target.value })} /></label>}
      </div>)}
      {!track && !!previews.length && <div className="music-import-options">
        <label>{t("Volume inicial ")}<input type="range" min={0} max={1} step={.01} value={volume} disabled={busy} onChange={e => setVolume(+e.target.value)} /> <output>{Math.round(volume * 100)}%</output></label>
        <label><input type="checkbox" checked={repeat} disabled={busy} onChange={e => setRepeat(e.target.checked)} />{t(" Repetir")}</label>
      </div>}
      {(error || previewError) && <small role="alert" className="error-text">{t(error || previewError || "")}</small>}
      <button className="btn primary" disabled={!previews.length || busy || reading}>{track ? t("Vincular à faixa") : t("Adicionar à biblioteca")}</button>
    </form>}
  </Modal>;
}

function SourcePreview({ source, youtube, name, attached, preview }: {
  source: Extract<MusicSource, { kind: "youtube" }>; youtube?: YouTubeMetadata; name: string; attached?: boolean; preview?: boolean;
}) {
  const t = useTranslation();
  const [showPlayer, setShowPlayer] = useState(false);
  return <><div className="music-source-preview">
    {youtube?.thumbnail ? <img src={youtube.thumbnail} alt="" referrerPolicy="no-referrer" /> : <Music2 aria-hidden="true" />}
    <div>
      <a href={source.url} target="_blank" rel="noreferrer">{youtube?.title ?? name}</a>
      <small>{source.platform} · {t(musicTime(youtube?.duration ?? null))}</small>
      <small>{youtube?.restricted && t("O vídeo tem restrições de reprodução. ")}{attached
        ? t("A mixagem usa o arquivo associado.")
        : t("Para usar os efeitos e tocar na sessão, vincule um arquivo ou link direto de áudio autorizado.")}</small>
    </div>
  </div>
    {preview && youtube && !youtube.restricted && (showPlayer
      ? <iframe className="music-youtube-preview" src={"https://www.youtube-nocookie.com/embed/" + source.videoId + "?playsinline=1"}
        title={t("Player do YouTube · ") + name} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture" allowFullScreen />
      : <button type="button" className="btn" onClick={() => setShowPlayer(true)}>{t("Ver prévia no YouTube")}</button>)}
  </>;
}
