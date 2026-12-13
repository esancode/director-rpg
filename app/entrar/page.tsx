import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { AccountForm } from "@/components/account-form";
import { Brand } from "@/components/brand";
import { LanguagePicker } from "@/components/language";
import { accountConfigured, signupEnabled } from "@/lib/server";
import { getTranslation } from "@/lib/locale";
import { noIndex } from "@/lib/seo";

export const metadata = noIndex;

export default async function SignInPage() {
  const t = await getTranslation();
  await connection();
  return <main className="access-shell"><section className="access-card panel">
    <Brand showVersion /><h1>{t("Começar a mestrar")}</h1>
    {accountConfigured() ? <Suspense fallback={<p role="status">{t("Carregando acesso…")}</p>}>
      <AccountForm signup={signupEnabled()} />
    </Suspense> : <p>{t("Explore o estúdio local neste navegador. O acesso por conta depende da configuração do operador da instalação.")}</p>}
    <Link href="/demo" className="btn">{t("Experimentar o estúdio local")}</Link>
    <LanguagePicker />
  </section></main>;
}
