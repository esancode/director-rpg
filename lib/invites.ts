import type { Session } from "./model";
import { inviteIsValid } from "./policy.ts";

export function inviteRole(session: Session, invite: string, now: number, hours: number) {
  if (!inviteIsValid(session.startedAt, session.inviteExpiry?.[invite], now, hours)) return null;
  if (session.spectator === invite) return { role: "spectator" as const };
  const slot = Object.keys(session.slots).find(key => session.slots[key] === invite);
  return slot ? { role: "player" as const, slot } : null;
}
