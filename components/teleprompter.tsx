"use client";

import { useEffect, useRef, useState } from "react";
import { cueAt, type Cinematic } from "@/lib/cinematics";
import { useTranslation } from "./language";

const preferenceKey = "director-cinematic-prompter";
const defaults = { enabled: true, size: 30, position: "bottom", opacity: .86, width: 780,
  align: "center", count: 1, previous: true, next: true, progressive: false };
export type PrompterPreferences = typeof defaults;

export function usePrompter() {
  const [value, setValue] = useState<PrompterPreferences>(() => {
    try { return { ...defaults, ...JSON.parse(localStorage.getItem(preferenceKey) ?? "{}") }; }
    catch { return defaults; }
  });
  function update(patch: Partial<PrompterPreferences>) {
    const next = { ...value, ...patch };
    setValue(next);
    try { localStorage.setItem(preferenceKey, JSON.stringify(next)); } catch { /* Use this tab's preference. */ }
  }
  return [value, update] as const;
}

export function PrompterSettings({ preferences: p, update }: {
  preferences: PrompterPreferences; update: (v: Partial<PrompterPreferences>) => void;
}) {
  const t = useTranslation();
  return <div className="cinema-prompter-settings">
    <label>{t("Tamanho do texto")}<input type="range" min={16} max={60} value={p.size} onChange={e => update({ size: +e.target.value })} /></label>
    <label>{t("Opacidade do fundo")}<input type="range" min={0} max={1} step={.05} value={p.opacity} onChange={e => update({ opacity: +e.target.value })} /></label>
    <label>{t("Largura máxima")}<input type="range" min={320} max={1100} step={20} value={p.width} onChange={e => update({ width: +e.target.value })} /></label>
    <label>{t("Posição")}<select value={p.position} onChange={e => update({ position: e.target.value })}>
      <option value="top">{t("Superior")}</option><option value="center">{t("Centro")}</option><option value="bottom">{t("Inferior")}</option>
    </select></label>
    <label>{t("Alinhamento")}<select value={p.align} onChange={e => update({ align: e.target.value })}>
      <option value="left">{t("Esquerda")}</option><option value="center">{t("Centro")}</option><option value="right">{t("Direita")}</option>
    </select></label>
    <label>{t("Trechos por lado")}<input type="number" min={1} max={3} value={p.count} onChange={e => update({ count: Math.min(3, Math.max(1, +e.target.value)) })} /></label>
    {([["enabled", "Teleprompter"], ["previous", "Trechos anteriores"], ["next", "Próximos trechos"], ["progressive", "Destacar palavras"]] as const)
      .map(([key, label]) => <label className="cinema-check" key={key}><input type="checkbox" checked={p[key]} onChange={e => update({ [key]: e.target.checked })} />{t(label)}</label>)}
  </div>;
}

export function Teleprompter({ item, time, heldAt, preferences: p }: {
  item: Cinematic; time: number; heldAt?: number; preferences: PrompterPreferences;
}) {
  const t = useTranslation();
  const prompter = useRef<HTMLElement>(null);
  const line = useRef<HTMLDivElement>(null);
  const ms = heldAt ?? time;
  const cues = item.narration;
  const live = cueAt(cues, ms);
  const firstFuture = cues.findIndex(cue => cue.startMs > ms);
  const next = firstFuture < 0 ? cues.length : firstFuture;
  const current = live >= 0 ? live : heldAt !== undefined && next > 0 ? next - 1 : -1;
  const cue = cues[current];
  useEffect(() => {
    const panel = prompter.current, active = line.current;
    if (panel && active && panel.scrollHeight > panel.clientHeight) {
      panel.scrollTop = Math.max(0, active.offsetTop - panel.clientHeight / 3);
    }
  }, [cue?.id, p.enabled]);
  if (!p.enabled) return null;
  const before = current >= 0 ? current : next;
  const marker = heldAt === undefined ? undefined : item.pauseMarkers.find(pause => pause.timeMs === heldAt);
  const progress = cue ? Math.max(0, Math.min(1, (ms - cue.startMs) / (cue.endMs - cue.startMs))) : 0;
  const words = cue?.text.split(/(\s+)/).filter(Boolean) ?? [];
  let characters = 0;
  return <section ref={prompter} className={"cinema-prompter cinema-prompter-" + p.position} aria-label="Teleprompter"
    style={{ "--prompter-weight": p.opacity, "--prompter-width": p.width + "px", "--prompter-size": p.size + "px",
      textAlign: p.align } as React.CSSProperties}>
    {p.previous && cues.slice(Math.max(0, before - p.count), before).map(previous => <p key={previous.id} className="cinema-line-before">{previous.text}</p>)}
    {cue && <div ref={line} key={cue.id} className="cinema-line-current">
      <p>{p.progressive ? words.map((word, index) => {
        characters += word.length;
        return <span key={index} className={characters <= cue.text.length * progress ? "cinema-word-read" : undefined}>{word}</span>;
      }) : cue.text}</p>
      <small>{Math.max(0, (cue.endMs - ms) / 1000).toFixed(1)} s</small>
      {cue.privateInstruction && <p className="cinema-note">{cue.privateInstruction}</p>}
    </div>}
    {p.next && cues.slice(next, next + p.count).map(future => <p key={future.id} className="cinema-line-next">{future.text}</p>)}
    {marker?.privateNote && <p className="cinema-note">{marker.privateNote}</p>}
    {heldAt !== undefined && <small>{t("Pressione Espaço para continuar.")}</small>}
    {(cues.length > 0 || heldAt !== undefined) && <progress max={item.durationMs} value={Math.min(time, item.durationMs)} aria-label={t("Progresso da cinematic")} />}
  </section>;
}
