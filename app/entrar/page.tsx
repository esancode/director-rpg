import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AccountForm } from "@/components/account-form";
import { Brand } from "@/components/brand";
import { accountConfigured, signupEnabled } from "@/lib/server";

export default async function SignInPage() {
  await connection();
  return <main className="access-shell"><section className="access-card panel">
    <Brand showVersion /><h1>Começar a mestrar</h1>
    {accountConfigured() ? <Suspense fallback={<p role="status">Carregando acesso…</p>}>
      <AccountForm signup={signupEnabled()} />
    </Suspense> : <p>Explore o estúdio local neste navegador. O acesso por conta depende da configuração do operador da instalação.</p>}
    <Link href="/demo" className="btn">Experimentar o estúdio local</Link>
  </section></main>;
}
