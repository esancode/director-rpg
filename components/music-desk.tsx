"use client";

import { ArrowDown, ArrowUp, AudioLines, ListPlus, Music2, Pause, Pencil, Play, Plus, Repeat, Search, Square, Trash2, Volume2, Waves } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useStore } from "zustand";
import { message } from "@/lib/client";
import { usesMusicAsset } from "@/lib/campaigns";
import { removeMusicFile } from "@/lib/music-files";
import type { MusicCommand, MusicLibrary, MusicTrack } from "@/lib/music-model";
import type { Studio } from "@/lib/model";
import { MusicImport, musicTime } from "./music-import";
import type { DirectorMusic } from "./music-player";
import { useTranslation } from "@/components/language";

function MixRange({ label, value, max = 1, step = .01, onLive, onCommit }: {
  label: string; value: number; max?: number; step?: number; onLive?: (value: number) => void; onCommit: (value: number) => void;
}) {
  const [draft, setDraft] = useState<number | null>(null);
  const commit = useRef(onCommit);
  useEffect(() => { commit.current = onCommit; }, [onCommit]);
  const current = draft ?? value;
  function flush() {
    if (draft === null) return;
    commit.current(draft);
    setDraft(null);
  }
  useEffect(() => {
    if (draft === null) return;
    const timer = window.setTimeout(() => { commit.current(draft); setDraft(null); }, 320);
    return () => window.clearTimeout(timer);
  }, [draft]);
  return <label className="music-range">
    <span>{label}</span>
    <input type="range" min={0} max={max} step={step} value={current} onPointerUp={flush} onKeyUp={flush} onBlur={flush} onChange={e => {
      const next = +e.target.value;
      setDraft(next);
      onLive?.(next);
    }} />
    <output>{max === 1 ? Math.round(current * 100) + "%" : current + " s"}</output>
  </label>;
}

export function MusicDesk({ library, music, hosted, ready, onChange }: {
  library: MusicLibrary; music: DirectorMusic; hosted: boolean; ready: boolean; onChange: (command: MusicCommand) => Promise<Studio>;
}) {
  const t = useTranslation();
  const playing = useStore(music.playback);
  const [search, setSearch] = useState("");
  const [listId, setListId] = useState("");
  const [newList, setNewList] = useState("");
  const [rename, setRename] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [importing, setImporting] = useState<{ track?: MusicTrack } | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [fadeDraft, setFadeDraft] = useState<number>();
  const list = library.lists.find(item => item.id === listId);
  const text = search.trim().toLocaleLowerCase("pt-BR");
  const filtered = library.tracks.filter(track => (!list || list.trackIds.includes(track.id)) && track.name.toLocaleLowerCase("pt-BR").includes(text));
  const current = playing.current;
  const canControl = Boolean(current || playing.outgoing.length || playing.loading);
  const crossfade = fadeDraft ?? library.crossfade;

  function change(command: MusicCommand) {
    setError("");
    void onChange(command).catch(reason => setError(message(reason)));
  }

  function toggle(track: MusicTrack) {
    if (current?.id === track.id && !playing.paused && !playing.ending) music.pause();
    else void music.play(track, crossfade);
  }

  return <section className="panel music-desk" aria-label={t("Direção sonora")}>
    <div className="music-heading">
      <h2><Music2 />{t(" Direção Sonora")}</h2>
      <button className="btn primary" onClick={() => setImporting({})}><Plus />{t(" Adicionar música")}</button>
    </div>
    <div className="music-body">
      <div className="music-library">
        <div className="music-filters">
          <label className="music-search"><Search size={15} aria-hidden="true" /><input type="search" aria-label={t("Pesquisar músicas")} placeholder={t("Pesquisar músicas")} value={search} onChange={e => setSearch(e.target.value)} /></label>
          <select aria-label={t("Lista de músicas")} value={list?.id ?? ""} onChange={e => setListId(e.target.value)}>
            <option value="">{t("Todas as músicas")}</option>
            {library.lists.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
          </select>
        </div>
        <div className="music-list">
          {filtered.map(track => {
            const active = current?.id === track.id;
            const live = active && !playing.paused && !playing.ending;
            const index = library.tracks.indexOf(track);
            return <div key={track.id} className={"music-row " + (active ? "playing" : "")}>
              <button type="button" className="icon-btn music-play" aria-label={(live ? t("Pausar ") : t("Reproduzir ")) + track.name}
                title={!track.asset ? t("Vincule um áudio para reproduzir na sessão") : live ? t("Pausar") : t("Reproduzir")}
                disabled={!track.asset || !ready || playing.loading === track.id} onClick={() => toggle(track)}>
                {playing.loading === track.id ? <AudioLines /> : live ? <Pause /> : <Play />}
              </button>
              {rename === track.id ? <form className="music-rename" onSubmit={e => {
                e.preventDefault();
                const name = String(new FormData(e.currentTarget).get("name")).trim();
                if (name) { change({ action: "music-edit", id: track.id, values: { name } }); setRename(null); }
              }}>
                <input aria-label={t("Nome da música")} name="name" defaultValue={track.name} maxLength={100} required autoFocus />
                <button className="btn">{t("Salvar")}</button>
                <button type="button" className="btn" onClick={() => setRename(null)}>{t("Cancelar")}</button>
              </form> : <div className="music-title">
                <strong title={track.name}>{track.name}</strong>
                <small>{track.source?.kind === "youtube" && track.asset
                  ? <button type="button" className="music-source-link" onClick={() => setImporting({ track })}>{track.source.platform}</button>
                  : track.source?.kind === "youtube" ? track.source.platform : track.source ? t("Áudio externo") : null}
                {track.source && " · "}{track.asset ? musicTime(track.duration)
                  : <button type="button" className="music-source-link" onClick={() => setImporting({ track })}>{t("Vincular áudio à sessão")}</button>}</small>
              </div>}
              {deleting === track.id ? <div className="music-row-actions">
                <button className="btn" onClick={() => {
                  if (active || playing.loading === track.id) music.stop(.2);
                  setDeleting(null);
                  setError("");
                  void onChange({ action: "music-remove", id: track.id })
                    .then(studio => {
                      if (track.asset && !usesMusicAsset(studio, track.asset)) return removeMusicFile(track.asset, hosted);
                    }).catch(reason => setError(message(reason)));
                }}>{t("Excluir faixa")}</button><button className="btn" onClick={() => setDeleting(null)}>{t("Cancelar")}</button>
              </div> : <div className="music-row-actions">
                <MixRange label={t("Volume de ") + track.name} value={track.volume} onLive={volume => music.setTrack({ ...track, volume })}
                  onCommit={volume => change({ action: "music-edit", id: track.id, values: { volume } })} />
                <button className="icon-btn" title={t("Repetir faixa")} aria-pressed={track.repeat} onClick={() => {
                  music.setTrack({ ...track, repeat: !track.repeat });
                  change({ action: "music-edit", id: track.id, values: { repeat: !track.repeat } });
                }}><Repeat /></button>
                {!list && <>
                  <button className="icon-btn music-order" title={t("Mover faixa para cima")} disabled={index <= 0} onClick={() => change({ action: "music-move", id: track.id, direction: -1 })}><ArrowUp /></button>
                  <button className="icon-btn music-order" title={t("Mover faixa para baixo")} disabled={index >= library.tracks.length - 1} onClick={() => change({ action: "music-move", id: track.id, direction: 1 })}><ArrowDown /></button>
                </>}
                <button className="icon-btn" title={t("Renomear faixa")} onClick={() => setRename(track.id)}><Pencil /></button>
                <button className="icon-btn" title={t("Excluir faixa")} onClick={() => setDeleting(track.id)}><Trash2 /></button>
              </div>}
            </div>;
          })}
          {!filtered.length && <p className="music-empty">{text ? t("Nenhuma música encontrada.") : list ? t("Adicione faixas a esta lista.") : t("Importe MP3, WAV ou OGG para começar.")}</p>}
        </div>
        <div className="music-list-tools">
          <form onSubmit={e => {
            e.preventDefault();
            const name = newList.trim();
            if (!name) return;
            const item = { id: crypto.randomUUID(), name, trackIds: [] };
            setError("");
            void onChange({ action: "music-list", list: item }).then(() => { setListId(item.id); setNewList(""); }).catch(reason => setError(message(reason)));
          }}>
            <input aria-label={t("Nome da nova lista")} maxLength={100} placeholder={t("Nova lista")} value={newList} onChange={e => setNewList(e.target.value)} />
            <button className="icon-btn" title={t("Criar lista")} disabled={!newList.trim()}><ListPlus /></button>
          </form>
          {list && <>
            <select aria-label={t("Adicionar ou retirar faixa da lista")} value="" onChange={e => {
              const track = e.target.value;
              if (!track) return;
              const trackIds = list.trackIds.includes(track) ? list.trackIds.filter(id => id !== track) : [...list.trackIds, track];
              change({ action: "music-list", list: { ...list, trackIds } });
            }}>
              <option value="">{t("Organizar faixas da lista")}</option>
              {library.tracks.map(track => <option key={track.id} value={track.id}>{list.trackIds.includes(track.id) ? t("Retirar · ") : t("Adicionar · ")}{track.name}</option>)}
            </select>
            <button className="icon-btn" title={t("Excluir lista")} onClick={() => { change({ action: "music-list-remove", id: list.id }); setListId(""); }}><Trash2 /></button>
          </>}
        </div>
      </div>
      <aside className="music-mix" aria-label={t("Mix de música")}>
        <div className={"music-now " + (current ? "active" : "")}><AudioLines /><div><small>{playing.pausing ? t("Pausando…") : playing.paused ? t("Pausada") : current ? t("Em reprodução") : t("Em espera")}</small><strong>{current?.name ?? t("Nenhuma música")}</strong></div></div>
        <div className="music-progress"><input type="range" min={0} max={playing.duration || 1}
          step={.05} value={playing.elapsed} disabled={!current || !playing.duration} aria-label={t("Posição da música")}
          onChange={event => music.seek(event.currentTarget.valueAsNumber)} /><span>{musicTime(playing.elapsed)} / {musicTime(playing.duration)}</span></div>
        <div className="music-transport">
          <button className="icon-btn" title={playing.paused ? t("Retomar música") : t("Pausar música")} disabled={!canControl} onClick={() => playing.paused ? void music.resume() : music.pause()}>{playing.paused ? <Play /> : <Pause />}</button>
          <button className="icon-btn" title={t("Parar música suavemente")} disabled={!canControl} onClick={() => music.stop(Math.min(3, crossfade || .5))}><Square /></button>
          <button className="btn" disabled={!current} onClick={() => music.stop(crossfade || .5)}><Waves size={15} /> Fade out</button>
        </div>
        <div className="music-mix-row"><Volume2 size={15} /><MixRange label={t("Volume geral das músicas")} value={library.volume} onLive={music.setVolume} onCommit={volume => change({ action: "music-mix", values: { volume } })} /></div>
        <MixRange label="Crossfade" value={crossfade} max={15} step={.5} onLive={setFadeDraft} onCommit={value => {
          setError("");
          void onChange({ action: "music-mix", values: { crossfade: value } })
            .catch(error => setError(message(error))).finally(() => setFadeDraft(draft => draft === value ? undefined : draft));
        }} />
        {playing.transition !== null && <div className="music-transition">
          <small>{t("Transição em andamento")}</small><progress aria-label={t("Progresso da transição")} max={1} value={playing.transition} />
          {playing.outgoing.length > 0 && <small>{t("Saindo · ")}{playing.outgoing.join(", ")}</small>}
          {current && !playing.ending && <small>{t("Entrando · ")}{current.name}</small>}
        </div>}
        {playing.loading && <small role="status">{t("Carregando · ")}{library.tracks.find(track => track.id === playing.loading)?.name ?? t("áudio")}</small>}
        {!ready && <small className="muted">{t("Inicie a sessão para reproduzir.")}</small>}
      </aside>
    </div>
    {importing && <MusicImport track={importing.track} tracks={library.tracks} hosted={hosted} onChange={onChange} onClose={() => setImporting(null)}
      onSaved={text => { setImporting(null); setListId(""); setSearch(""); setNotice(text); setError(""); }} />}
    {notice && <small className="muted" role="status">{t(notice)}</small>}
    {(error || playing.error) && <small className="error-text" role="alert">{t(error || playing.error || "")}</small>}
  </section>;
}
