import { cookies } from "next/headers";
import { z } from "zod";
import type { Session } from "@supabase/supabase-js";
import { accessCookie, authClient, clearMasterAccess, errorResponse, fail, limitRequest, readJson, refreshCookie, requestAddress, requireOrigin, signupEnabled } from "@/lib/server";

const credentials = { email: z.email().trim().max(254), password: z.string().min(8).max(128) };
const schema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("login"), ...credentials }),
  z.object({ action: z.literal("signup"), ...credentials }),
  z.object({ action: z.literal("refresh") }),
  z.object({ action: z.literal("logout") }),
]);
const headers = { "Cache-Control": "private, no-store" };

export async function POST(request: Request) {
  try {
    requireOrigin(request);
    const parsed = schema.safeParse(await readJson(request, 4096));
    if (!parsed.success) return fail(400, "Informe um e-mail válido e uma senha de 8 a 128 caracteres.");
    const command = parsed.data;
    if (command.action === "logout") {
      await clearMasterAccess();
      return Response.json({ ok: true }, { headers });
    }
    const jar = await cookies();
    const client = authClient();
    const address = requestAddress(request);
    const secure = new URL(process.env.DIRECTOR_PUBLIC_URL || request.url).protocol === "https:";
    let session: Session | null;
    if (command.action === "refresh") {
      const refresh = jar.get(refreshCookie)?.value ?? fail(401, "Entre novamente para continuar.");
      await limitRequest("refresh", refresh, 12, 60);
      const result = await client.auth.refreshSession({ refresh_token: refresh });
      session = result.data.session;
      if (!session) return fail(401, "Sua sessão de acesso expirou. Entre novamente.");
    } else {
      const email = command.email.toLowerCase();
      await limitRequest("account-ip", address, address === "shared" ? 120 : 24, 900);
      await limitRequest("account-email", email, 8, 900);
      if (command.action === "signup") {
        if (!signupEnabled()) return fail(403, "O cadastro público está fechado nesta instalação.");
        const result = await client.auth.signUp({
          email, password: command.password,
          options: { emailRedirectTo: new URL("/entrar", process.env.DIRECTOR_PUBLIC_URL || request.url).href },
        });
        if (result.error?.status === 429) return fail(429, "Muitos pedidos de cadastro. Tente novamente mais tarde.");
        if (result.error?.code === "weak_password") return fail(400, "Use uma senha mais forte. Prefira uma frase longa e exclusiva.");
        if (result.error?.status && result.error.status >= 500) return fail(503, "O envio de confirmação está indisponível. Tente novamente.");
        if (!result.data.session) return Response.json({ checkEmail: true }, { headers });
        session = result.data.session;
      } else {
        const result = await client.auth.signInWithPassword({ email, password: command.password });
        session = result.data.session;
        if (!session) return fail(401, "Não foi possível entrar. Confira o e-mail, a senha e a confirmação do cadastro.");
      }
    }
    const options = { httpOnly: true, sameSite: "lax" as const, secure, path: "/", maxAge: 30 * 86400 };
    jar.set(accessCookie, session.access_token, options);
    jar.set(refreshCookie, session.refresh_token, options);
    jar.delete("director_host");
    return Response.json({ ok: true }, { headers });
  } catch (error) { return errorResponse(error); }
}
