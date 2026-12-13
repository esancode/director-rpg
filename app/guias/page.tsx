import { Brand } from "@/components/brand";
import { JsonLd } from "@/components/json-ld";
import { guidePath, guides } from "@/lib/guides";
import { breadcrumbs, publicMetadata } from "@/lib/seo";

export const metadata = publicMetadata({
  title: "Guias de RPG online para mestres | Director RPG",
  description: "Tutoriais para preparar mesas de RPG online, criar overlays, configurar câmeras, mixar trilhas e hospedar o Director RPG.",
  path: "/guias", language: "pt-BR",
});

export default function GuideIndex() {
  return <main className="public-document public-guide">
    <Brand href="/pt-br" />
    <nav className="public-breadcrumb" aria-label="Caminho da página">
      <a href="/pt-br">Início</a><span aria-hidden="true">/</span><span aria-current="page">Guias</span>
    </nav>
    <JsonLd data={{ "@context": "https://schema.org", ...breadcrumbs([{ name: "Início", path: "/pt-br" }, { name: "Guias", path: "/guias" }]) }} />
    <h1>Guias para mestrar RPG online</h1>
    <p>Prepare sua mesa e descubra como controlar câmeras, mapas, cenas e trilhas durante a narração. Os tutoriais usam a interface do Director RPG como exemplo.</p>
    <ul className="public-guide-list">
      {guides.map(guide => <li key={guide.slug}>
        <h2><a href={guidePath(guide.slug)}>{guide.shortTitle}</a></h2>
        <p>{guide.description}</p>
      </li>)}
    </ul>
    <p><a href="/guia">Guia rápido do mestre</a> · <a href="/demo">Demonstração sem cadastro</a></p>
  </main>;
}
