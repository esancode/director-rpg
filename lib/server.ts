import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { AccessToken, DataPacket_Kind, RoomServiceClient, TrackSource } from "livekit-server-sdk";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { newStudio, prepareStudio, type Studio } from "./model";
import { directorLimits, isSameOrigin } from "./policy";
import { getTranslation } from "./locale";

export const uuidPattern = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
export const secretPattern = /^[a-zA-Z0-9_-]{32}$/;
export const freshSecret = () => randomBytes(24).toString("base64url");
export const hash = (secret: string) => createHash("sha256").update(secret).digest("hex");
export const guestCookie = (invite: string) => "director_" + invite;
export const bucket = "director-assets";

export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };
export function errorResponse(error: unknown) {
  if (error instanceof HttpError) return Response.json({ error: error.message }, { status: error.status });
  // Provider messages can contain request URLs, identifiers or credentials.
  console.error("[director] Falha interna.");
  return Response.json({ error: "Não foi possível concluir a operação. Tente novamente." }, { status: 500 });
}

export const configured = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
export const accountConfigured = () => configured() && Boolean(process.env.SUPABASE_PUBLISHABLE_KEY);
export const signupEnabled = () => accountConfigured() && process.env.DIRECTOR_ALLOW_SIGNUP === "true";
export const accessCookie = "director_account";
export const refreshCookie = "director_refresh";
const hostCookie = "director_host";
const hostKeyPattern = /^[a-zA-Z0-9_-]{43}$/;
const safeEqual = (a: string, b: string) => {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
};
function masterProof() {
  const key = process.env.DIRECTOR_MASTER_KEY ?? "";
  return hostKeyPattern.test(key) ? hash("director-host:" + key) : null;
}
const legacyConfigured = () => configured() && masterProof() !== null &&
  uuidPattern.test(process.env.DIRECTOR_STUDIO_ID ?? "");
export const studioConfigured = () => accountConfigured() || legacyConfigured();
export function db() {
  if (!configured()) fail(503, "Configure o Supabase para usar sessões online.");
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
}
export async function hasMasterAccess() {
  return Boolean(await masterIdentity());
}
export function authClient() {
  if (!accountConfigured()) return fail(503, "O acesso por conta ainda não foi configurado.");
  return createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "pkce" },
  });
}
async function masterIdentity() {
  const jar = await cookies();
  const token = jar.get(accessCookie)?.value;
  if (token && accountConfigured()) {
    const { data } = await authClient().auth.getUser(token);
    const identity = data.user?.is_anonymous ? undefined : data.user?.id;
    if (identity && uuidPattern.test(identity)) return { id: identity, token };
    return null;
  }
  const proof = masterProof();
  return legacyConfigured() && proof !== null && safeEqual(jar.get(hostCookie)?.value ?? "", proof)
    ? { id: process.env.DIRECTOR_STUDIO_ID! } : null;
}
export async function grantMasterAccess(key: string, secure: boolean) {
  if (!legacyConfigured()) fail(404, "O acesso por link privado está desativado.");
  const proof = masterProof()!;
  if (!hostKeyPattern.test(key) || !safeEqual(hash("director-host:" + key), proof)) fail(401, "Link privado inválido.");
  (await cookies()).set(hostCookie, proof, { httpOnly: true, sameSite: "lax", secure, path: "/", maxAge: 30 * 86400 });
}
export async function clearMasterAccess() {
  const jar = await cookies();
  const token = jar.get(accessCookie)?.value;
  if (token && accountConfigured()) await authClient().auth.admin.signOut(token, "local").catch(() => undefined);
  jar.delete(hostCookie);
  jar.delete(accessCookie);
  jar.delete(refreshCookie);
}
export async function owner() {
  if (!studioConfigured()) fail(503, "O estúdio online ainda não foi configurado.");
  return (await masterIdentity())?.id ?? fail(401, "Entre na sua conta de mestre para continuar.");
}
type Row = { owner: string; revision: number; state: Studio; session_id: string | null };
export async function masterStudioRow() {
  const master = await masterIdentity() ?? fail(401, "Entre na sua conta de mestre para continuar.");
  if (!master.token) return studioRow(master.id);
  const client = createClient(process.env.SUPABASE_URL!, process.env.SUPABASE_PUBLISHABLE_KEY!, {
    accessToken: async () => master.token,
  });
  const read = () => client.from("director_studios").select("*").eq("owner", master.id).maybeSingle<Row>();
  let result = await read();
  if (!result.error && !result.data) {
    await studioRow(master.id);
    result = await read();
  }
  if (result.error || !result.data) throw result.error ?? new Error("Studio missing");
  return { ...result.data, state: prepareStudio(result.data.state) };
}
export async function studioRow(key: string, field: "owner" | "session_id" = "owner"): Promise<Row> {
  const client = db();
  const read = () => client.from("director_studios").select("*").eq(field, key).maybeSingle<Row>();
  const { data, error } = await read();
  if (error) throw error;
  if (data) return { ...data, state: prepareStudio(data.state) };
  if (field === "session_id") return fail(404, "Sessão encerrada ou convite inválido.");
  const result = await client.from("director_studios").upsert({ owner: key, state: newStudio(await getTranslation()) }, { onConflict: "owner", ignoreDuplicates: true });
  if (result.error) throw result.error;
  const created = await read();
  if (!created.data) throw created.error ?? new Error("Studio missing");
  return { ...created.data, state: prepareStudio(created.data.state) };
}
export async function updateStudio<T>(key: string, change: (studio: Studio) => T, field: "owner" | "session_id" = "owner") {
  const client = db();
  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await studioRow(key, field);
    const result = change(row.state);
    if (!row.session_id && row.state.session) {
      const { data, error } = await client.rpc("director_start_session", {
        p_owner: row.owner, p_revision: row.revision, p_session: row.state.session.id, p_state: row.state,
        p_max: directorLimits().sessions, p_max_hours: directorLimits().sessionHours,
      });
      if (error) throw error;
      if (data === -2) return fail(429, "O estúdio atingiu o limite de sessões simultâneas. Tente mais tarde.");
      if (typeof data === "number" && data > 0) return { studio: row.state, result, revision: data };
      continue;
    }
    const { data, error } = await client.from("director_studios")
      .update({ state: row.state, session_id: row.state.session?.id ?? null, revision: row.revision + 1 })
      .eq("owner", row.owner).eq("revision", row.revision).select("revision").maybeSingle();
    if (error) throw error;
    if (data) return { studio: row.state, result, revision: row.revision + 1 };
  }
  return fail(409, "A sessão mudou. Tente novamente.");
}

export function requireOrigin(request: Request) {
  if (!isSameOrigin(request.headers.get("origin"), request.url, process.env.DIRECTOR_PUBLIC_URL)) fail(403, "Origem inválida. Abra o endereço oficial do estúdio.");
}

export async function readJson(request: Request, limit = 1024 * 1024): Promise<unknown> {
  if (!request.headers.get("content-type")?.match(/^application\/json(?:;|$)/i)) return fail(415, "Formato da solicitação inválido.");
  if (+String(request.headers.get("content-length")) > limit) return fail(413, "A solicitação é grande demais.");
  const reader = request.body?.getReader();
  if (!reader) return fail(400, "Solicitação vazia.");
  const decoder = new TextDecoder();
  let value = "", size = 0;
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) return fail(413, "A solicitação é grande demais.");
      value += decoder.decode(chunk.value, { stream: true });
    }
    try { return JSON.parse(value + decoder.decode()); }
    catch { return fail(400, "Solicitação inválida."); }
  } finally { await reader.cancel().catch(() => undefined); }
}

export async function limitRequest(action: string, identity: string, count: number, window = 60) {
  const { data, error } = await db().rpc("director_rate_limit", {
    p_key: hash(action + ":" + identity), p_window: window, p_limit: count,
  });
  if (error) throw error;
  if (data !== true) return fail(429, "Muitas tentativas. Aguarde um pouco e tente novamente.");
}

export function requestAddress(request: Request) {
  const header = process.env.VERCEL ? "x-vercel-forwarded-for" : process.env.DIRECTOR_TRUSTED_IP_HEADER;
  const value = header ? request.headers.get(header)?.split(",")[0].trim() : undefined;
  return value && /^[0-9a-f:.]{3,45}$/i.test(value) ? value : "shared";
}

export const liveConfigured = () => Boolean(process.env.LIVEKIT_URL && process.env.LIVEKIT_API_KEY && process.env.LIVEKIT_API_SECRET);
function liveOptions() {
  if (!liveConfigured()) fail(503, "Configure o LiveKit para usar sessões online.");
  return { url: process.env.LIVEKIT_URL!, key: process.env.LIVEKIT_API_KEY!, secret: process.env.LIVEKIT_API_SECRET! };
}
export function roomService() {
  const { url, key, secret } = liveOptions();
  return new RoomServiceClient(url.replace(/^ws/, "http"), key, secret);
}
export function sessionIsActive(session: Studio["session"]) {
  return !!session && session.startedAt + directorLimits().sessionHours * 3600000 > Date.now();
}

export async function ensureRoom(room: string) {
  const service = roomService();
  if ((await service.listRooms([room])).length) return;
  const limits = directorLimits();
  try { await service.createRoom({ name: room, maxParticipants: 1 + limits.players + limits.spectators, emptyTimeout: 180, departureTimeout: 30 }); }
  catch (error) { if (!(await service.listRooms([room])).length) throw error; }
}
export async function signalStage(room: string, revision: number) {
  try {
    await roomService().sendData(room, new TextEncoder().encode(String(revision)), DataPacket_Kind.RELIABLE, { topic: "director-stage" });
  } catch {
    console.warn("[director] Sinal da sessão indisponível.");
  }
}
export async function mediaToken(room: string, identity: string, name: string, role: "host" | "player" | "spectator") {
  const { url, key, secret } = liveOptions();
  const token = new AccessToken(key, secret, { identity, name, ttl: "90s" });
  token.addGrant({
    room, roomJoin: true, canSubscribe: true, canPublish: role !== "spectator", canPublishData: false,
    ...(role === "player" ? { canPublishSources: [TrackSource.CAMERA, TrackSource.MICROPHONE] } : {}),
  });
  return { url, token: await token.toJwt(), identity, video: directorLimits().video };
}
