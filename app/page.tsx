/* eslint-disable @next/next/no-img-element -- static screenshot of the actual demo */
import Link from "next/link";
import { connection } from "next/server";
import { Aperture, Camera, Clapperboard, Eye, Headphones, ImageIcon, Link2, Monitor, Waves } from "lucide-react";
import { publicHttps } from "@/lib/policy";
import { ptBR, version } from "@/lib/i18n";

const features = [
  [ImageIcon, "Overlays personalizados"], [Camera, "Câmeras e microfones"],
  [Link2, "Convites individuais"], [Headphones, "Direção sonora com crossfade"],
  [Waves, "Transições cinematográficas"], [Monitor, "Tabletops com capa"],
  [Clapperboard, "Controle de cenas"], [Eye, "Modo espectador"],
] as const;

export default async function Home() {
  await connection();
  const repository = publicHttps(process.env.DIRECTOR_REPOSITORY_URL);
  const labels = ptBR.publicHome;
  return <main id="conteudo" className="public-home">
    <header className="public-nav">
      <Link href="/" className="brand"><span className="brand-mark"><Aperture /></span><strong>Director RPG</strong></Link>
      <nav aria-label="Navegação pública"><Link href="/guia">Documentação</Link><Link href="/estudio">Entrar</Link></nav>
    </header>
    <section className="public-intro">
      <div className="public-copy">
        <small className="muted">v{version} • Public Beta</small>
        <h1>{labels.tagline}</h1>
        <p>{labels.intro}</p>
        <div className="public-actions">
          <Link href="/estudio" className="btn primary">{labels.start}</Link>
          {repository ? <a href={repository} className="btn">{labels.source}</a> : <Link href="/guia#codigo" className="btn">{labels.source}</Link>}
        </div>
        <p className="muted">Gratuito, de código aberto e sem anúncios. Hospede na sua própria infraestrutura.</p>
      </div>
      <figure className="public-preview">
        <img width={1440} height={900} src="/capturas/estudio.png" alt="Captura do estúdio Director RPG com preview da transmissão, lista de jogadores, direção sonora e faixa de cenas." fetchPriority="high" />
        <figcaption>Estúdio do mestre com a campanha modelo O Outro Lado.</figcaption>
      </figure>
    </section>
    <section className="public-features" aria-label="Funcionalidades">
      {features.map(([Icon, label]) => <div key={label}><Icon aria-hidden="true" size={19} />{label}</div>)}
    </section>
    <footer className="public-footer">
      <p>Ferramenta independente para RPG de mesa.</p>
      <Link href="/demo">Experimentar o estúdio local</Link>
      <Link href="/guia#hospedagem">Hospedagem própria</Link>
      <Link href="/privacidade">Privacidade</Link>
    </footer>
  </main>;
}
