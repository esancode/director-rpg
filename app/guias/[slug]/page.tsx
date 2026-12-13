/* eslint-disable @next/next/no-img-element -- precompressed captures with explicit dimensions */
import { notFound } from "next/navigation";
import Link from "next/link";
import { Brand } from "@/components/brand";
import { JsonLd } from "@/components/json-ld";
import { guidePath, guides, type Guide } from "@/lib/guides";
import { breadcrumbs, publicMetadata } from "@/lib/seo";
import { siteUrl } from "@/lib/site";

type Route = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return guides.map(({ slug }) => ({ slug }));
}

async function findGuide(params: Route["params"]): Promise<Guide> {
  const { slug } = await params;
  return guides.find(guide => guide.slug === slug) ?? notFound();
}

export async function generateMetadata({ params }: Route) {
  const guide = await findGuide(params);
  return publicMetadata({ title: guide.title + " | Director RPG", description: guide.description,
    path: guidePath(guide.slug), language: "pt-BR", article: true });
}

export default async function GuideArticle({ params }: Route) {
  const guide = await findGuide(params);
  const path = guidePath(guide.slug);
  return <main className="public-document public-guide">
    <Brand href="/pt-br" />
    <nav className="public-breadcrumb" aria-label="Caminho da página">
      <a href="/pt-br">Início</a><span aria-hidden="true">/</span>
      <Link href="/guias" prefetch={false}>Guias</Link><span aria-hidden="true">/</span><span aria-current="page">{guide.shortTitle}</span>
    </nav>
    <JsonLd data={{ "@context": "https://schema.org", "@graph": [
      breadcrumbs([{ name: "Início", path: "/pt-br" }, { name: "Guias", path: "/guias" }, { name: guide.shortTitle, path }]),
      { "@type": "Article", headline: guide.title, description: guide.description, inLanguage: "pt-BR",
        url: siteUrl(path), mainEntityOfPage: siteUrl(path), ...(guide.image && { image: siteUrl(guide.image.src) }) },
    ] }} />
    <article>
      <header><h1>{guide.title}</h1><p className="guide-answer">{guide.answer}</p></header>
      {guide.image && <figure className="guide-capture">
        <img src={guide.image.src} width={guide.image.width} height={guide.image.height} alt={guide.image.alt} loading="lazy" decoding="async" />
        <figcaption>Captura da campanha de demonstração do Director RPG.</figcaption>
      </figure>}
      {guide.sections.map(section => <section key={section.heading}>
        <h2>{section.heading}</h2>
        <p>{section.text}</p>
        {section.steps && <ol>{section.steps.map(step => <li key={step}>{step}</li>)}</ol>}
      </section>)}
      <p className="guide-action"><a href={guide.action.href} className="btn primary">{guide.action.label}</a></p>
    </article>
    <nav className="guide-related" aria-labelledby="related-guides">
      <h2 id="related-guides">Continue preparando a mesa</h2>
      <ul>{guides.filter(item => guide.related.includes(item.slug)).map(item =>
        <li key={item.slug}><a href={guidePath(item.slug)}>{item.title}</a></li>)}</ul>
    </nav>
  </main>;
}
