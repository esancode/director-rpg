"use client";

import { Upload } from "lucide-react";
import { useState } from "react";
import { importCinematicVideo } from "@/lib/cinematic-media";
import { importImage, message } from "@/lib/client";
import type { WaitingScreen } from "@/lib/intermission";
import { musicMetadata, storeMusic } from "@/lib/music-files";
import type { MusicTrack } from "@/lib/music-model";
import { useTranslation } from "./language";

export function WaitingSettings({ screen, tracks, hosted, save }: {
  screen?: WaitingScreen; tracks: MusicTrack[]; hosted: boolean; save: (screen: Partial<WaitingScreen>) => Promise<unknown>;
}) {
  const t = useTranslation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  function run(task: () => Promise<unknown>) {
    setBusy(true); setError("");
    void task().catch(reason => setError(message(reason))).finally(() => setBusy(false));
  }
  return <div className="setting-card">
    <h2>{t("Tela de espera")}</h2>
    <p>{t("A imagem ou o vídeo e a trilha são usados na próxima pausa.")}</p>
    <label className="btn file-button"><Upload />{t("Importar imagem ou vídeo")}
      <input type="file" accept="image/png,image/jpeg,image/webp,video/mp4,video/webm,.mp4,.webm" disabled={busy} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = "";
        if (!file) return;
        run(async () => {
          if (/\.(mp4|webm)$/i.test(file.name)) {
            const clip = await importCinematicVideo(file, hosted, false);
            await save({ media: { kind: "video", asset: clip.videoAssetId } });
          } else {
            const image = await importImage(file, hosted);
            await save({ media: { kind: "image", asset: image.name } });
          }
        });
      }} />
    </label>
    {screen?.media && <button className="btn" disabled={busy} onClick={() => run(() => save({ media: null }))}>
      {t(screen.media.kind === "image" ? "Remover imagem de espera" : "Remover vídeo de espera")}
    </button>}
    <label>{t("Música de espera")}<select disabled={busy} value={screen?.music?.asset ?? ""} onChange={e => {
      const track = tracks.find(track => track.asset && track.asset === e.target.value);
      run(() => save({ music: track?.asset ? { asset: track.asset, volume: track.volume } : null }));
    }}>
      <option value="">{t("Sem música")}</option>
      {screen?.music && !tracks.some(track => track.asset === screen.music?.asset) &&
        <option value={screen.music.asset}>{t("Música de espera importada")}</option>}
      {tracks.filter((track, index) => track.asset && tracks.findIndex(other => other.asset === track.asset) === index)
        .map(track => <option key={track.id} value={track.asset}>{track.name}</option>)}
    </select></label>
    <label className="btn file-button"><Upload />{t("Importar música de espera")}
      <input type="file" accept=".mp3,.wav,.ogg,audio/mpeg,audio/wav,audio/ogg" disabled={busy} onChange={e => {
        const file = e.target.files?.[0]; e.target.value = "";
        if (!file) return;
        run(async () => {
          const audio = await musicMetadata(file);
          await storeMusic(audio.asset, audio.blob, hosted);
          await save({ music: { asset: audio.asset, volume: .7 } });
        });
      }} />
    </label>
    {busy && <small role="status">{t("Salvando…")}</small>}
    {error && <small role="alert" className="error-text">{t(error)}</small>}
  </div>;
}
