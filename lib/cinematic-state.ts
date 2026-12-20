import { controlCinematic, publicCinematic, repeatsCinematicMusic, type CinematicCommand } from "./cinematics.ts";
import { activateOverlay, defaultTransition, type Studio } from "./model.ts";

export function changeCinematic(studio: Studio, command: CinematicCommand, now = Date.now()) {
  const library = studio.cinematics ?? [];
  if (command.action === "cinematic-save") {
    const item = command.cinematic;
    if (studio.session?.cinematic?.id === item.id) throw new Error("Encerre a reprodução ou o pré-carregamento antes de editar.");
    if (item.endBehavior === "nextScene" && !(item.musicLoop && item.musicAssetId) && !studio.overlays.some(scene => scene.id === item.nextSceneId)) {
      throw new Error("Selecione uma cena de destino.");
    }
    const existing = library.some(c => c.id === item.id);
    if (!existing && library.length >= 40) throw new Error("A campanha atingiu o limite de cinematics.");
    studio.cinematics = existing ? library.map(c => c.id === item.id ? item : c) : [...library, item];
    return;
  }
  if (command.action === "cinematic-remove") {
    if (studio.session?.cinematic?.id === command.id) throw new Error("Encerre a reprodução ou o pré-carregamento antes de editar.");
    studio.cinematics = library.filter(c => c.id !== command.id);
    return;
  }
  const session = studio.session;
  if (!session || session.id !== command.session) throw new Error("A sessão foi alterada.");
  if (session.waiting && (command.action === "cinematic-prepare" ||
    ["start", "resume", "seek"].includes(command.control))) throw new Error("Retome a campanha antes de reproduzir a cinematic.");
  if (command.action === "cinematic-prepare") {
    if (session.cinematic && session.cinematic.playback.status !== "loading") throw new Error("Encerre a cinematic atual primeiro.");
    const item = library.find(c => c.id === command.id);
    if (!item) throw new Error("Cinematic indisponível.");
    session.cinematic = { id: item.id, playback: publicCinematic(item, command.playbackId, now) };
    return;
  }
  const active = session.cinematic;
  const item = active && library.find(c => c.id === active.id);
  if (!active || !item) throw new Error("Cinematic indisponível.");
  const next = controlCinematic(active.playback, command, now);
  if (command.control === "ended" && next && repeatsCinematicMusic(next)) {
    active.playback = next;
    return;
  }
  if (command.control === "ended" && item.endBehavior === "nextScene") {
    const scene = studio.overlays.find(o => o.id === item.nextSceneId);
    if (scene) {
      const transition = scene.sceneTransition ?? studio.transition ?? defaultTransition;
      activateOverlay(studio, scene.id, transition, now);
      studio.visualTransition = undefined;
      if (next && transition.mode !== "cut" && transition.duration > 0) {
        active.playback = { ...next, exit: { mode: transition.mode, duration: transition.duration, startsAt: now + 220 } };
        return;
      }
    }
  }
  if (next && (command.control !== "ended" || item.endBehavior === "freeze")) active.playback = next;
  else delete session.cinematic;
}
