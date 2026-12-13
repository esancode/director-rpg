import { Camera, Clapperboard, Headphones, ImageIcon } from "lucide-react";
import Link from "next/link";
import { Brand } from "./brand";
import { JsonLd } from "./json-ld";
import { PublicLanguagePicker } from "./public-language-picker";
import { translation, version, type Language } from "@/lib/i18n";
import { marketing } from "@/lib/public-content";
import { homeDescription, publicMetadata } from "@/lib/seo";
import { homeAlternates, repositoryUrl, siteName, siteUrl } from "@/lib/site";

const icons = [ImageIcon, Headphones, Clapperboard, Camera];
const capture = "/capturas/estudio-director-rpg";
const homepage = { en: "/", "pt-BR": "/pt-br" };

export function homeMetadata(language: Language) {
  return publicMetadata({ title: marketing[language].title, description: homeDescription[language],
    path: homepage[language], language, alternates: homeAlternates });
}

export function PublicHome({ language }: { language: Language }) {
  const english = language === "en";
  const t = translation(language);
  const copy = marketing[language];
  const repository = repositoryUrl();
  const url = siteUrl(homepage[language]);
  const site = siteUrl("/");
  return <main id="conteudo" className="public-home">
    <JsonLd data={{ "@context": "https://schema.org", "@graph": [
      { "@type": "WebSite", "@id": site + "#website", name: siteName, url: site,
        inLanguage: ["en", "pt-BR"] },
      { "@type": "WebApplication", "@id": url + "#application", name: siteName, url, inLanguage: language,
        description: copy.intro, image: siteUrl("/brand/logo.svg"), screenshot: siteUrl(capture + ".png"),
        applicationCategory: "MultimediaApplication", operatingSystem: "Web",
        browserRequirements: english
          ? "Browser with HTTPS access and camera and microphone permissions for online sessions."
          : "Navegador com acesso por HTTPS e permissões de câmera e microfone para sessões online.",
        softwareVersion: version, license: "https://opensource.org/license/mit",
        sameAs: [repository], isAccessibleForFree: true,
        offers: { "@type": "Offer", price: 0, priceCurrency: "BRL" },
        featureList: copy.benefits.map(([name]) => name) },
    ] }} />
    <header className="public-nav">
      <Brand href={homepage[language]} />
      <nav aria-label={t("Navegação pública")}>
        <Link href={english ? "/guide" : "/guias"} prefetch={false}>{english ? "Guide" : "Guias"}</Link>
        <a href="/estudio">{t("Entrar")}</a>
        <PublicLanguagePicker language={language} paths={homepage} label={t("Idioma")} />
      </nav>
    </header>
    <section className="public-intro">
      <div className="public-copy">
        <small className="muted">v{version} · {english ? "Public beta" : "Beta pública"}</small>
        <h1>{t("Você conta a história. O Director cuida da experiência.")}</h1>
        <p>{copy.intro}</p>
        <div className="public-actions">
          <a href="/estudio" className="btn primary">{t("Começar a mestrar")}</a>
          <a href="/demo" className="btn">{english ? "Try without an account" : "Experimentar sem conta"}</a>
        </div>
        <p className="muted">{english
          ? "Only the GM needs an account to host online. Players and spectators join by invite."
          : "Só o mestre precisa de conta para criar a sessão online. Jogadores e espectadores entram por convite."}</p>
      </div>
      <figure className="public-preview">
        <picture>
          <source type="image/webp" srcSet={capture + "-720.webp 720w, " + capture + "-1440.webp 1440w"}
            sizes="(max-width: 780px) calc(100vw - 36px), min(58vw, 815px)" />
          <img width={1440} height={900} src={capture + ".png"}
            alt={t("Captura do estúdio Director RPG com preview da transmissão, lista de jogadores, direção sonora e faixa de cenas.")} fetchPriority="high" />
        </picture>
        <figcaption>{t("Estúdio do mestre com a campanha modelo O Outro Lado.")}</figcaption>
      </figure>
    </section>
    <section className="public-benefits" aria-labelledby="session-workflow">
      <h2 id="session-workflow">{english ? "Prepare the table. Run the session." : "Da preparação à sessão ao vivo"}</h2>
      <div className="public-benefit-grid">
        {copy.benefits.map(([heading, description, href], index) => {
          const Icon = icons[index];
          return <article key={href}>
            <Icon aria-hidden="true" size={20} />
            <h3><a href={href} hrefLang="pt-BR">{heading}{english && <span className="sr-only"> (guide in Portuguese)</span>}</a></h3>
            <p>{description}</p>
          </article>;
        })}
      </div>
    </section>
    <section className="public-faq" aria-labelledby="common-questions">
      <h2 id="common-questions">{english ? "Frequently asked questions" : "Perguntas frequentes"}</h2>
      {copy.faq.map(([question, answer]) => <details key={question}>
        <summary>{question}</summary>
        <p>{answer}</p>
      </details>)}
    </section>
    <footer className="public-footer">
      <a href={repository}>{t("Ver código-fonte")}</a>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- load the Portuguese document language when navigating from English */}
      <a href="/guias/como-hospedar-director-rpg" hrefLang="pt-BR">{english ? "Self-hosting guide (PT-BR)" : "Guia de hospedagem própria"}</a>
      <a href={english ? "/privacy" : "/privacidade"}>{t("Privacidade")}</a>
      <a href={english ? "/pt-br" : "/"} hrefLang={english ? "pt-BR" : "en"} lang={english ? "pt-BR" : "en"}>{english ? "Português" : "English"}</a>
    </footer>
  </main>;
}
