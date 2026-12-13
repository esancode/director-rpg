"use client";
/* eslint-disable @next/next/no-img-element -- private campaign assets have existing signed URLs */

import { Aperture, Check, ChevronDown, Copy, Pencil, Plus, Settings, Trash2, Upload } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { importImage, message, type AssetSource } from "@/lib/client";
import { activeCampaign, campaignList, id, type Campaign, type Studio } from "@/lib/model";
import type { CampaignCommand, CampaignFields } from "@/lib/campaigns";
import { Modal } from "./modal";
import { useTranslation } from "@/components/language";

type Dialog = { type: "manage" } | { type: "form"; campaign?: Campaign }
  | { type: "confirm"; command: CampaignCommand; name: string; ending: boolean };

export function CampaignPicker({ studio, assets, hosted, disabled, onChange, onSelect }: {
  studio: Studio; assets: AssetSource; hosted: boolean; disabled: boolean;
  onChange: (command: CampaignCommand) => Promise<Studio>; onSelect: () => void;
}) {
  const t = useTranslation();
  const root = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [dialog, setDialog] = useState<Dialog>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const current = activeCampaign(studio);
  const campaigns = campaignList(studio);
  const filtered = campaigns.filter(item => item.campaign.toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")));
  const session = studio.session?.id ?? null;

  useEffect(() => {
    if (!open) return;
    const close = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  function show(next?: Dialog) { setOpen(false); setError(""); setDialog(next); }

  async function perform(getCommand: () => Promise<CampaignCommand> | CampaignCommand, after?: Dialog) {
    setBusy(true);
    setError("");
    try {
      const next = await onChange(await getCommand());
      if (next.campaignId !== current.id) onSelect();
      show(after);
    } catch (reason) { setError(message(reason)); }
    finally { setBusy(false); }
  }

  function select(item: Campaign) {
    if (item.id === current.id) { setOpen(false); return; }
    const command = { action: "campaign-select", id: item.id, confirmedSession: session } as const;
    if (session) show({ type: "confirm", command, name: item.campaign, ending: true });
    else void perform(() => command);
  }

  const editing = dialog?.type === "form" ? dialog.campaign : undefined;
  return <div className="campaign-picker" ref={root} onKeyDown={event => {
    if (event.key === "Escape" && open) { setOpen(false); root.current?.querySelector("button")?.focus(); }
  }}>
    <button type="button" className="campaign-button" aria-label={t("Campanha ") + current.campaign}
      aria-expanded={open} aria-controls={open ? "campaign-list" : undefined} disabled={disabled || busy}
      onClick={() => { setQuery(""); setError(""); setOpen(!open); }}>
      <span><span className="campaign-prefix">{t("Campanha ")}</span>{current.campaign}</span><ChevronDown size={15} />
    </button>
    {open && <div className="campaign-dropdown panel" id="campaign-list">
      {campaigns.length > 7 && <input type="search" aria-label={t("Pesquisar campanhas")} placeholder={t("Pesquisar campanhas")} value={query} onChange={event => setQuery(event.target.value)} />}
      <div className="campaign-options">
        {filtered.map(item => <button className="btn campaign-option" key={item.id} disabled={busy}
          aria-current={item.id === current.id ? "true" : undefined} onClick={() => select(item)}>
          <CampaignIcon campaign={item} assets={assets} /><span>{item.campaign}</span>
          {item.id === current.id && <Check size={15} />}
        </button>)}
        {!filtered.length && <small className="muted">{t("Nenhuma campanha encontrada.")}</small>}
      </div>
      <div className="campaign-dropdown-actions">
        {error && <small className="error-text" role="alert">{t(error)}</small>}
        <button className="btn primary" onClick={() => show({ type: "form" })}><Plus />{t(" Nova campanha")}</button>
        <button className="btn" onClick={() => show({ type: "manage" })}><Settings />{t(" Gerenciar campanhas")}</button>
      </div>
    </div>}
    {dialog && <Modal title={dialog.type === "manage" ? t("Gerenciar campanhas") : dialog.type === "form"
      ? editing ? t("Editar campanha") : t("Nova campanha")
      : dialog.command.action === "campaign-delete" ? t("Excluir campanha") : t("Trocar de campanha")} onClose={() => { if (!busy) show(); }}>
      {dialog.type === "manage" && <div className="campaign-manage">
        {campaigns.map(item => <div className="campaign-manage-row" key={item.id}>
          <CampaignIcon campaign={item} assets={assets} /><div><strong>{item.campaign}</strong>{item.description && <small>{item.description}</small>}</div>
          <button type="button" className="icon-btn" title={t("Editar campanha")} disabled={busy} onClick={() => show({ type: "form", campaign: item })}><Pencil /></button>
          <button type="button" className="icon-btn" title={t("Duplicar campanha")} disabled={busy}
            onClick={() => void perform(() => ({ action: "campaign-copy", id: item.id, newId: id() }), { type: "manage" })}><Copy /></button>
          <button type="button" className="icon-btn danger-text" title={t("Excluir campanha")} disabled={busy || campaigns.length < 2}
            onClick={() => show({ type: "confirm", name: item.campaign, ending: !!session && item.id === current.id,
              command: { action: "campaign-delete", id: item.id, confirmedSession: item.id === current.id ? session : null } })}><Trash2 /></button>
        </div>)}
      </div>}
      {dialog.type === "form" && <CampaignForm campaign={editing} assets={assets} busy={busy}
        ending={!editing && !!session} onSubmit={(values, file) => {
          void perform(async () => {
            if (file) values.emblem = (await importImage(file, hosted)).name;
            return editing ? { action: "campaign-edit", id: editing.id, values }
              : { action: "campaign-create", id: id(), values, confirmedSession: session };
          }, editing ? { type: "manage" } : undefined);
        }} />}
      {dialog.type === "confirm" && <div className="device-modal">
        <p>{dialog.command.action === "campaign-delete" ? t("Excluir") : t("Mudar para")} <strong>{dialog.name}</strong>?</p>
        {dialog.ending && <p>{t("Ao confirmar, a sessão em andamento será encerrada e os convidados serão desconectados.")}</p>}
        <button className="btn primary" disabled={busy} onClick={() => void perform(() => dialog.command)}>
          {dialog.command.action === "campaign-delete" ? t("Excluir campanha") : t("Encerrar sessão e trocar")}
        </button>
        <button className="btn" disabled={busy} onClick={() => show()}>{t("Cancelar")}</button>
      </div>}
      {error && <small className="error-text" role="alert">{t(error)}</small>}
    </Modal>}
  </div>;
}

function CampaignIcon({ campaign, assets }: { campaign: Campaign; assets: AssetSource }) {
  const url = campaign.emblem && assets(campaign.emblem);
  return <span className="campaign-avatar">{url ? <img src={url} alt="" /> : <Aperture size={16} />}</span>;
}

function CampaignForm({ campaign, assets, ending, busy, onSubmit }: {
  campaign?: Campaign; assets: AssetSource; ending: boolean; busy: boolean;
  onSubmit: (values: CampaignFields, file?: File) => void;
}) {
  const t = useTranslation();
  const [file, setFile] = useState<File>();
  const [image, setImage] = useState(campaign?.emblem);
  const [confirmed, setConfirmed] = useState(false);
  return <form onSubmit={event => {
    event.preventDefault();
    if (busy || (ending && !confirmed)) return;
    const data = new FormData(event.currentTarget);
    const name = String(data.get("name")).trim();
    if (name) onSubmit({ campaign: name, description: String(data.get("description")).trim() || undefined, emblem: image }, file);
  }}>
    <label>{t("Nome")}<input name="name" required maxLength={100} defaultValue={campaign?.campaign} autoFocus /></label>
    <label>{t("Descrição opcional")}<textarea name="description" rows={3} maxLength={600} defaultValue={campaign?.description} /></label>
    <div className="campaign-form-image">
      {image && !file && <img src={assets(image)} alt="" />}
      <label className="btn file-button"><Upload /> {file?.name ?? (image ? t("Trocar imagem") : t("Adicionar imagem opcional"))}
        <input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={event => {
          setFile(event.target.files?.[0]); event.target.value = "";
        }} />
      </label>
      {(image || file) && <button type="button" className="btn" disabled={busy} onClick={() => { setFile(undefined); setImage(undefined); }}>{t("Remover")}</button>}
    </div>
    {ending && <label className="check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} />{t(" Encerrar a sessão atual ao criar")}</label>}
    <button className="btn primary" disabled={busy || (ending && !confirmed)}>{busy ? t("Salvando…") : campaign ? t("Salvar campanha") : t("Criar campanha")}</button>
  </form>;
}
