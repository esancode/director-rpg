"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { account, message, refreshAccount } from "@/lib/client";

export function AccountForm({ signup }: { signup: boolean }) {
  const params = useSearchParams();
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (params.get("retomar") === "1") void refreshAccount().then(ok => {
      if (ok) location.replace("/estudio");
    });
  }, [params]);
  return <form onSubmit={event => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true); setError(""); setNotice("");
    void account({ action: creating ? "signup" : "login", email: fields.get("email"), password: fields.get("password") })
      .then(result => {
        if (result.checkEmail) setNotice("Confira sua caixa de e-mail para confirmar o cadastro. Depois, entre com sua senha.");
        else location.replace("/estudio");
      }).catch(reason => setError(message(reason))).finally(() => setBusy(false));
  }}>
    <label>E-mail<input name="email" type="email" maxLength={254} autoComplete="username" required /></label>
    <label>Senha<input name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} minLength={8} maxLength={128} required /></label>
    {!!notice && <p role="status">{notice}</p>}
    {!!error && <p role="alert" className="error-text">{error}</p>}
    <button className="btn primary" disabled={busy}>{busy ? "Aguarde…" : creating ? "Criar conta" : "Entrar"}</button>
    {signup && <button type="button" className="btn" disabled={busy} onClick={() => { setCreating(!creating); setError(""); }}>
      {creating ? "Já tenho conta" : "Criar uma conta gratuita"}
    </button>}
  </form>;
}
