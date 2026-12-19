import { cookies } from "next/headers";
import { z } from "zod";
import { activateOverlay, defaultCampaignId, id, moveLayer, overlaySchema, stageOf, type Session } from "@/lib/model";
import { campaignCommands, changeCampaign } from "@/lib/campaigns";
import { musicCommand, updateMusic } from "@/lib/music-model";
import { inviteRole as validInvite } from "@/lib/invites";
import { directorLimits, inviteIsValid } from "@/lib/policy";
import { cinematicCommands } from "@/lib/cinematics";
import { changeCinematic } from "@/lib/cinematic-state";
import { changeWaiting, publicWaiting, waitingCommands } from "@/lib/intermission";
import { clearMasterAccess, ensureRoom, errorResponse, fail, freshSecret, grantMasterAccess, guestCookie, hash, limitRequest, liveConfigured, masterStudioRow, mediaToken, owner, readJson, requestAddress, requireOrigin, roomService, secretPattern, sessionIsActive, signalStage, studioRow, updateStudio, uuidPattern } from "@/lib/server";

const privateResponse = { headers: { "Cache-Control": "private, no-store" } };
const actionSchema = z.discriminatedUnion("action", [
  ...musicCommand,
  ...campaignCommands,
  ...cinematicCommands,
  ...waitingCommands,
  z.object({ action: z.literal("masterAccess"), key: z.string().length(43) }),
  z.object({ action: z.literal("closeMasterAccess") }),
  z.object({ action: z.literal("campaign"), name: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("save"), overlay: overlaySchema }),
  z.object({ action: z.literal("remove"), id: z.uuid() }),
  z.object({ action: z.literal("active"), id: z.uuid(), scene: z.boolean().optional() }),
  z.object({ action: z.literal("overlay-move"), from: z.uuid(), to: z.uuid() }),
  z.object({ action: z.literal("slot"), id: z.uuid(), name: z.string().trim().min(1).max(100) }),
  z.object({ action: z.literal("start") }),
  z.object({ action: z.literal("end") }),
  z.object({ action: z.literal("hostToken") }),
  z.object({ action: z.literal("invite"), slot: z.uuid().or(z.literal("spectator")), enabled: z.boolean() }),
  z.object({ action: z.literal("decision"), id: z.uuid(), approve: z.boolean() }),
  z.object({ action: z.literal("capture"), id: z.uuid().nullable(), session: z.uuid().optional() }),
  z.object({ action: z.literal("tabletop-visibility"), hidden: z.boolean(), session: z.uuid() }),
  z.object({ action: z.literal("hostCameraMirror"), session: z.uuid(), mirrored: z.boolean() }),
  z.object({ action: z.literal("guestCameraMirror"), session: z.uuid(), invite: z.string().regex(secretPattern), mirrored: z.boolean() }),
  z.object({ action: z.literal("apply"), session: z.uuid(), invite: z.string().regex(secretPattern), name: z.string().trim().min(1).max(60), proof: z.string().regex(secretPattern) }),
  z.object({ action: z.literal("guestToken"), session: z.uuid(), invite: z.string().regex(secretPattern) }),
  z.object({ action: z.literal("leave"), session: z.uuid(), invite: z.string().regex(secretPattern) }),
]);
function inviteRole(session: Session, invite: string) {
  if (!sessionIsActive(session)) return fail(404, "A sessão expirou ou foi encerrada.");
  return validInvite(session, invite, Date.now(), directorLimits().inviteHours) ?? fail(404, "Este convite expirou ou foi revogado. Peça um novo ao mestre.");
}
async function guest(sessionId: string, invite: string) {
  if (!uuidPattern.test(sessionId) || !secretPattern.test(invite)) fail(404, "Convite inválido.");
  const { state, revision } = await studioRow(sessionId, "session_id");
  const session = state.session ?? fail(404, "Sessão encerrada.");
  const role = inviteRole(session, invite);
  const proof = (await cookies()).get(guestCookie(invite))?.value;
  const request = role.role === "player" && proof ? session.requests.find(r => r.slot === role.slot && r.secret === hash(proof)) : undefined;
  return { state, session, request, proof, role, revision };
}

export async function GET(req: Request) {
  try {
    const params = new URL(req.url).searchParams;
    const session = params.get("session");
    const since = params.get("since");
    if (!session) {
      const row = await masterStudioRow();
      if (since === String(row.revision)) return Response.json({ unchanged: true, serverNow: Date.now() }, privateResponse);
      return Response.json({ studio: row.state, revision: row.revision, live: liveConfigured(), serverNow: Date.now() }, privateResponse);
    }
    const current = await guest(session, params.get("invite") ?? "");
    if (since === String(current.revision)) return Response.json({ unchanged: true, serverNow: Date.now() }, privateResponse);
    const status = current.role.role === "spectator" ? "approved" : current.request?.state ?? "new";
    const slot = current.role.role === "player" ? current.role.slot : undefined;
    const slotName = current.state.slots.find(s => s.id === slot)?.name;
    const stage = status === "approved" ? stageOf(current.state, true) : undefined;
    if (stage && current.role.role === "player") stage.waiting = publicWaiting(current.session.waiting);
    return Response.json({ status, stage, slotName, campaign: current.state.campaign, role: current.role.role, revision: current.revision, serverNow: Date.now() }, privateResponse);
  } catch (error) { return errorResponse(error); }
}

export async function POST(req: Request) {
  try {
    requireOrigin(req);
    const body = await readJson(req);
    const parsed = actionSchema.safeParse(body);
    const command = parsed.success ? parsed.data : fail(400, "Revise os dados da operação.");
    const limits = directorLimits();
    const address = requestAddress(req);
    const guard = typeof body === "object" && body && "campaignGuard" in body ? body.campaignGuard : undefined;
    if (command.action === "masterAccess") {
      await limitRequest("master-link", address, 20, 900);
      await grantMasterAccess(command.key, new URL(process.env.DIRECTOR_PUBLIC_URL || req.url).protocol === "https:");
      return Response.json({ ok: true }, privateResponse);
    }
    if (command.action === "closeMasterAccess") {
      await clearMasterAccess();
      return Response.json({ ok: true }, privateResponse);
    }
    if (command.action === "apply") {
      const { session, invite, name, proof } = command;
      await limitRequest("apply-ip", address, address === "shared" ? 120 : 20, 600);
      await limitRequest("apply-invite", invite, 18, 600);
      await updateStudio(session, studio => {
        const current = studio.session!;
        const role = inviteRole(current, invite);
        const slot = role.role === "player" ? role.slot : fail(403, "Convite de espectador.");
        const secret = hash(proof);
        if (current.requests.some(r => r.slot === slot && r.secret === secret)) return;
        if (current.requests.some(r => r.slot === slot && r.state === "approved")) fail(409, "Este espaço já está ocupado.");
        if (current.requests.length >= 240) fail(429, "O limite de solicitações desta sessão foi atingido.");
        if (current.requests.filter(r => r.slot === slot && r.state === "pending").length >= 10) fail(429, "Aguarde o mestre revisar os pedidos deste espaço.");
        current.requests.push({ id: id(), slot, name, state: "pending", secret });
      }, "session_id");
      (await cookies()).set(guestCookie(invite), proof, { httpOnly: true, sameSite: "lax", secure: new URL(process.env.DIRECTOR_PUBLIC_URL || req.url).protocol === "https:", path: "/", maxAge: limits.inviteHours * 3600 });
      return Response.json({ ok: true });
    }
    if (command.action === "guestCameraMirror") {
      await limitRequest("camera-orientation", command.session + ":" + address, address === "shared" ? 100 : 25);
      const proof = (await cookies()).get(guestCookie(command.invite))?.value;
      const secret = proof ? hash(proof) : fail(403, "Aguarde a aprovação do mestre.");
      const { revision } = await updateStudio(command.session, studio => {
        const current = studio.session ?? fail(404, "Sessão encerrada.");
        const role = inviteRole(current, command.invite);
        const player = role.role === "player"
          ? current.requests.find(r => r.slot === role.slot && r.state === "approved" && r.secret === secret)
          : undefined;
        if (!player) return fail(403, "Apenas jogadores aprovados podem espelhar a própria câmera.");
        player.cameraMirrored = command.mirrored;
      }, "session_id");
      await signalStage(command.session, revision);
      return Response.json({ ok: true }, privateResponse);
    }
    if (command.action === "guestToken" || command.action === "leave") {
      await limitRequest("guest-media-ip", address, address === "shared" ? 240 : 40);
      const current = await guest(command.session, command.invite);
      if (current.role.role === "spectator") {
        const jar = await cookies();
        const proof = current.proof ?? freshSecret();
        const identity = "watch-" + hash(command.invite).slice(0, 12) + "-" + hash(proof).slice(0, 20);
        if (command.action === "leave") {
          if (current.proof) {
            await safelyRemove(command.session, identity);
            await updateStudio(command.session, studio => { delete studio.session!.spectatorSeats?.[identity]; }, "session_id");
            jar.delete(guestCookie(command.invite));
          }
          return Response.json({ ok: true }, privateResponse);
        }
        if (!limits.spectators) fail(403, "Este estúdio não disponibiliza vagas para espectadores.");
        await ensureRoom(command.session);
        const watching = new Set((await roomService().listParticipants(command.session))
          .filter(person => person.identity.startsWith("watch-")).map(person => person.identity));
        await updateStudio(command.session, studio => {
          const session = studio.session!;
          inviteRole(session, command.invite);
          const now = Date.now();
          const seats = Object.fromEntries(Object.entries(session.spectatorSeats ?? {})
            .filter(([identity, expiry]) => expiry > now || watching.has(identity)));
          for (const identity of watching) seats[identity] ??= now;
          if (!(identity in seats) && Object.keys(seats).length >= limits.spectators) fail(429, "Todas as vagas de espectador estão ocupadas.");
          seats[identity] = now + 120000;
          session.spectatorSeats = seats;
        }, "session_id");
        jar.set(guestCookie(command.invite), proof, { httpOnly: true, sameSite: "lax", secure: new URL(process.env.DIRECTOR_PUBLIC_URL || req.url).protocol === "https:", path: "/", maxAge: limits.inviteHours * 3600 });
        return Response.json(await mediaToken(command.session, identity, "Espectador", "spectator"), privateResponse);
      }
      const application = current.request?.state === "approved" ? current.request : fail(403, "Aguarde a aprovação do mestre.");
      if (command.action === "guestToken") {
        await ensureRoom(command.session);
        return Response.json(await mediaToken(command.session, application.id, application.name, "player"), privateResponse);
      }
      await updateStudio(command.session, studio => {
        studio.session!.requests = studio.session!.requests.filter(r => r.id !== application.id);
      }, "session_id");
      await safelyRemove(command.session, application.id);
      (await cookies()).delete(guestCookie(command.invite));
      return Response.json({ ok: true });
    }

    const key = await owner();
    if (command.action === "hostToken") {
      await limitRequest("host-media", key, 16);
      const row = await studioRow(key);
      const current = row.state.session ?? fail(409, "Inicie a sessão primeiro.");
      if (!sessionIsActive(current)) fail(409, "A sessão expirou. Inicie outra.");
      await ensureRoom(current.id);
      return Response.json(await mediaToken(current.id, "host", "Mestre", "host"), privateResponse);
    }
    if (command.action === "start") await limitRequest("start-session", key, 6, 600);
    const { studio, revision, result } = await updateStudio(key, state => {
      if (guard !== undefined && guard !== (state.campaignId ?? defaultCampaignId)) {
        fail(409, "A campanha foi alterada. Abra novamente a operação.");
      }
      switch (command.action) {
        case "waiting-settings": case "waiting-toggle":
          if ("session" in command && (!state.session || !sessionIsActive(state.session))) fail(409, "A sessão expirou. Inicie outra.");
          try { changeWaiting(state, command); }
          catch (error) { fail(409, error instanceof Error ? error.message : "A sessão foi alterada."); }
          break;
        case "cinematic-save": case "cinematic-remove": case "cinematic-prepare": case "cinematic-control":
          if ("session" in command && (!state.session || !sessionIsActive(state.session))) fail(409, "A sessão expirou. Inicie outra.");
          try { changeCinematic(state, command); }
          catch (error) { fail(409, error instanceof Error ? error.message : "Cinematic indisponível."); }
          break;
        case "campaign-create": case "campaign-select": case "campaign-edit": case "campaign-copy": case "campaign-delete": case "campaign-transition": {
          try {
            const room = changeCampaign(state, command);
            if (room) return { room, close: true };
          } catch (error) { fail(409, error instanceof Error ? error.message : "Não foi possível atualizar a campanha."); }
          break;
        }
        case "music-add": case "music-attach": case "music-edit": case "music-remove": case "music-move": case "music-mix": case "music-list": case "music-list-remove":
          try { state.music = updateMusic(state.music, command); }
          catch (error) { fail(409, error instanceof Error ? error.message : "Não foi possível atualizar a biblioteca."); }
          break;
        case "campaign": state.campaign = command.name; break;
        case "save": {
          const overlay = command.overlay;
          const index = state.overlays.findIndex(o => o.id === overlay.id);
          if (index < 0 && state.overlays.length >= 60) fail(409, "A biblioteca atingiu o limite de overlays.");
          if (index < 0) state.overlays.push(overlay);
          else state.overlays[index] = overlay;
          state.active ??= overlay.id;
          break;
        }
        case "remove":
          state.overlays = state.overlays.filter(o => o.id !== command.id);
          if (state.active === command.id) state.active = state.overlays[0]?.id ?? null;
          break;
        case "active":
          if (!state.overlays.some(o => o.id === command.id)) fail(404, "Overlay indisponível.");
          activateOverlay(state, command.id, command.scene ? state.overlays.find(o => o.id === command.id)?.sceneTransition : undefined);
          break;
        case "overlay-move": state.overlays = moveLayer(state.overlays, command.from, command.to); break;
        case "slot": {
          const slot = state.slots.find(s => s.id === command.id);
          if (slot) slot.name = command.name;
          else {
            if (state.slots.length >= 80) fail(409, "A campanha atingiu o limite de espaços.");
            state.slots.push({ id: command.id, name: command.name });
          }
          break;
        }
        case "start":
          if (!liveConfigured()) fail(503, "Configure o LiveKit antes de iniciar uma sessão online.");
          if (state.session && !sessionIsActive(state.session)) fail(409, "Encerre a sessão expirada antes de iniciar outra.");
          state.session ??= { id: id(), startedAt: Date.now(), slots: {}, spectator: null, requests: [], capture: null };
          break;
        case "end": {
          const room = state.session?.id;
          state.session = null;
          state.visualTransition = undefined;
          return { room, close: true };
        }
        default: {
          const current = state.session ?? fail(409, "Inicie a sessão primeiro.");
          if (command.action === "capture") {
            if (command.session && current.id !== command.session) fail(409, "A sessão foi alterada.");
            current.capture = command.id;
          }
          if (command.action === "tabletop-visibility") {
            if (current.id !== command.session) fail(409, "A sessão foi alterada.");
            current.tabletopHidden = command.hidden;
          }
          if (command.action === "hostCameraMirror") {
            if (current.id !== command.session) fail(409, "A sessão foi alterada.");
            current.hostCameraMirrored = command.mirrored;
          }
          if (command.action === "invite") {
            if (!sessionIsActive(current)) fail(409, "A sessão expirou. Inicie outra sessão.");
            const now = Date.now();
            const valid = (token: string) => inviteIsValid(current.startedAt, current.inviteExpiry?.[token], now, limits.inviteHours);
            current.inviteExpiry ??= {};
            const issue = () => {
              const token = freshSecret();
              current.inviteExpiry![token] = now + limits.inviteHours * 3600000;
              return token;
            };
            if (command.slot === "spectator") {
              if (command.enabled && !limits.spectators) fail(403, "Este estúdio não oferece vagas de espectador.");
              const previous = current.spectator;
              current.spectator = command.enabled ? previous && valid(previous) ? previous : issue() : null;
              if (previous && previous !== current.spectator) {
                delete current.inviteExpiry[previous];
                current.spectatorSeats = {};
                return { room: current.id, spectator: hash(previous).slice(0, 12) };
              }
            } else {
              const slot = command.slot;
              if (!state.slots.some(s => s.id === slot)) fail(404, "Espaço indisponível.");
              const previous = current.slots[slot];
              if (command.enabled && previous && valid(previous)) break;
              if (command.enabled) {
                if (!previous && Object.keys(current.slots).length >= limits.players) fail(429, "O limite de vagas de jogador foi atingido.");
                current.slots[slot] = issue();
              } else delete current.slots[slot];
              if (previous) {
                delete current.inviteExpiry[previous];
                const kicked = current.requests.filter(r => r.slot === slot && r.state === "approved").map(r => r.id);
                current.requests = current.requests.filter(r => r.slot !== slot);
                return { room: current.id, kicked };
              }
            }
          }
          if (command.action === "decision") {
            const request = current.requests.find(r => r.id === command.id) ?? fail(404, "Pedido indisponível.");
            if (command.approve && current.requests.filter(r => r.state === "approved").length >= limits.players) fail(429, "O limite de jogadores foi atingido.");
            if (command.approve && (request.state !== "pending" || current.requests.some(r => r.slot === request.slot && r.state === "approved"))) fail(409, "Este espaço já foi reservado.");
            const kicked = !command.approve && request.state === "approved" ? [request.id] : [];
            request.state = command.approve ? "approved" : "denied";
            if (command.approve) for (const other of current.requests) {
              if (other.id !== request.id && other.slot === request.slot && other.state === "pending") other.state = "denied";
            }
            return { room: current.id, kicked };
          }
        }
      }
    });
    if (result?.room) {
      const room = result.room;
      try {
        if (result.close) await roomService().deleteRoom(room);
        if (result.kicked) await Promise.all(result.kicked.map(identity => safelyRemove(room, identity)));
        if (result.spectator) {
          const participants = await roomService().listParticipants(room);
          await Promise.all(participants.filter(p => p.identity.startsWith("watch-" + result.spectator + "-")).map(p => safelyRemove(room, p.identity)));
        }
      } catch { console.warn("[director] Encerramento remoto indisponível."); }
    }
    if (studio.session && command.action !== "start" && !command.action.startsWith("music-")) await signalStage(studio.session.id, revision);
    return Response.json({ studio, revision, serverNow: Date.now() }, privateResponse);
  } catch (error) { return errorResponse(error); }
}

async function safelyRemove(room: string, identity: string) {
  try { await roomService().removeParticipant(room, identity); }
  catch { console.warn("[director] Desconexão remota indisponível."); }
}
