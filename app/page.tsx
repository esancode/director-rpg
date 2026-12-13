/* eslint-disable @next/next/no-img-element -- static screenshot of the actual demo */
import Link from "next/link";
import { connection } from "next/server";
import { Camera, Clapperboard, Eye, Headphones, ImageIcon, Link2, Monitor, Waves } from "lucide-react";
import { Brand } from "@/components/brand";
import { LanguagePicker } from "@/components/language";
import { publicHttps } from "@/lib/policy";
import { version } from "@/lib/i18n";
import { getTranslation } from "@/lib/locale";

const features = [
  [ImageIcon, "Overlays personalizados"], [Camera, "Câmeras e microfones"],
  [Link2, "Convites individuais"], [Headphones, "Direção sonora com crossfade"],
  [Waves, "Transições cinematográficas"], [Monitor, "Tabletops com capa"],
  [Clapperboard, "Controle de cenas"], [Eye, "Modo espectador"],
] as const;

export default async function Home() {
  await connection();
  const repository = publicHttps(process.env.DIRECTOR_REPOSITORY_URL);
  const t = await getTranslation();
  return <main id="conteudo" className="public-home">
    <header className="public-nav">
      <Brand href="/" />
      <nav aria-label={t("Navegação pública")}><Link href="/guia">{t("Documentação")}</Link><Link href="/estudio">{t("Entrar")}</Link><LanguagePicker /></nav>
    </header>
    <section className="public-intro">
      <div className="public-copy">
        <small className="muted">v{version} • Public Beta</small>
        <h1>{t("Você conta a história. O Director cuida da experiência.")}</h1>
        <p>{t("Reúna câmeras, trilhas sonoras, overlays e mapas para dirigir suas sessões de RPG de mesa em um só lugar.")}</p>
        <div className="public-actions">
          <Link href="/estudio" className="btn primary">{t("Começar a mestrar")}</Link>
          {repository ? <a href={repository} className="btn">{t("Ver código-fonte")}</a> : <Link href="/guia#codigo" className="btn">{t("Ver código-fonte")}</Link>}
        </div>
        <p className="muted">{t("Gratuito, de código aberto e sem anúncios. Hospede na sua própria infraestrutura.")}</p>
      </div>
      <figure className="public-preview">
        <img width={1440} height={900} src="/capturas/estudio-director-rpg.png" alt={t("Captura do estúdio Director RPG com preview da transmissão, lista de jogadores, direção sonora e faixa de cenas.")} fetchPriority="high" />
        <figcaption>{t("Estúdio do mestre com a campanha modelo O Outro Lado.")}</figcaption>
      </figure>
    </section>
    <section className="public-features" aria-label={t("Funcionalidades")}>
      {features.map(([Icon, label]) => <div key={label}><Icon aria-hidden="true" size={19} />{t(label)}</div>)}
    </section>
    <footer className="public-footer">
      <p>{t("Ferramenta independente para RPG de mesa.")}</p>
      <Link href="/demo">{t("Experimentar o estúdio local")}</Link>
      <Link href="/guia#hospedagem">{t("Hospedagem própria")}</Link>
      <Link href="/privacidade">{t("Privacidade")}</Link>
    </footer>
  </main>;
}
