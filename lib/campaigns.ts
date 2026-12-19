import { z } from "zod";
import { activeCampaign, campaignList, imageAsset, transitionSchema, type Campaign, type Studio } from "./model.ts";

const fields = z.object({
  campaign: z.string().trim().min(1).max(100),
  description: z.string().trim().max(600).optional(),
  emblem: imageAsset.optional(),
});
const confirmed = { confirmedSession: z.uuid().nullable() };
export const campaignCommands = [
  z.object({ action: z.literal("campaign-create"), id: z.uuid(), values: fields, ...confirmed }),
  z.object({ action: z.literal("campaign-select"), id: z.uuid(), ...confirmed }),
  z.object({ action: z.literal("campaign-edit"), id: z.uuid(), values: fields }),
  z.object({ action: z.literal("campaign-copy"), id: z.uuid(), newId: z.uuid() }),
  z.object({ action: z.literal("campaign-delete"), id: z.uuid(), ...confirmed }),
  z.object({ action: z.literal("campaign-transition"), transition: transitionSchema }),
] as const;
export type CampaignCommand = z.infer<(typeof campaignCommands)[number]>;
export type CampaignFields = z.infer<typeof fields>;

function select(studio: Studio, target: Campaign, others: Campaign[], confirmation: string | null) {
  const room = studio.session?.id ?? null;
  if (room !== confirmation) throw new Error("A sessão mudou. Confirme novamente antes de trocar de campanha.");
  const { id, ...data } = target;
  const shape = activeCampaign({ ...data, campaignId: id, session: null });
  Object.assign(studio, { campaign: shape.campaign, overlays: shape.overlays, active: shape.active, slots: shape.slots,
    music: shape.music, description: shape.description, emblem: shape.emblem, transition: shape.transition, cinematics: shape.cinematics, waitingScreen: shape.waitingScreen,
    campaignId: id, campaigns: others, session: null, visualTransition: undefined });
  return room;
}

export function changeCampaign(studio: Studio, command: CampaignCommand) {
  const current = activeCampaign(studio);
  const all = campaignList(studio);
  const target = "id" in command ? all.find(item => item.id === command.id) : undefined;
  switch (command.action) {
    case "campaign-create": {
      if (target) throw new Error("Campanha já criada.");
      const fresh: Campaign = { id: command.id, ...command.values, overlays: [], slots: [], active: null };
      return select(studio, fresh, all, command.confirmedSession);
    }
    case "campaign-select":
      if (!target) throw new Error("Campanha indisponível.");
      if (target.id === current.id) return null;
      return select(studio, target, all.filter(item => item.id !== target.id), command.confirmedSession);
    case "campaign-edit":
      if (!target) throw new Error("Campanha indisponível.");
      if (target.id === current.id) Object.assign(studio, {
        campaign: command.values.campaign, description: command.values.description, emblem: command.values.emblem,
      });
      else studio.campaigns = studio.campaigns?.map(item => item.id === target.id
        ? { ...item, ...command.values, description: command.values.description, emblem: command.values.emblem }
        : item);
      return null;
    case "campaign-copy":
      if (!target || all.some(item => item.id === command.newId)) throw new Error("Não foi possível duplicar a campanha.");
      studio.campaigns = [...studio.campaigns ?? [], {
        ...structuredClone(target), id: command.newId, campaign: (target.campaign + " (cópia)").slice(0, 100),
      }];
      return null;
    case "campaign-delete": {
      if (!target) throw new Error("Campanha indisponível.");
      const others = all.filter(item => item.id !== target.id);
      if (!others.length) throw new Error("Crie outra campanha antes de excluir esta.");
      if (target.id === current.id) return select(studio, others[0], others.slice(1), command.confirmedSession);
      studio.campaigns = others.filter(item => item.id !== current.id);
      return null;
    }
    case "campaign-transition":
      studio.transition = command.transition;
      return null;
  }
}

export function usesMusicAsset(studio: Studio, asset: string) {
  return studio.session?.waiting?.music?.asset === asset || campaignList(studio).some(campaign => campaign.music?.tracks.some(track => track.asset === asset) ||
    campaign.cinematics?.some(item => item.musicAssetId === asset) || campaign.waitingScreen?.music?.asset === asset);
}
