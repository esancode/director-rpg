import type { Metadata } from "next";
import type { Language } from "./i18n";
import { siteName, siteOrigin, siteUrl } from "./site";

export const noIndex: Metadata = { robots: { index: false, follow: false } };
export const shareImage = "/brand/open-graph.png";
export const homeDescription = {
  en: "Create custom overlays, arrange cameras, and mix music and scenes for online tabletop RPGs. Free and open source, with account-free guest invites.",
  "pt-BR": "Crie overlays personalizados, organize câmeras e controle músicas e cenas para RPG online. Gratuito, de código aberto e sem cadastro para convidados.",
} as const;

export function publicMetadata({ title, description, path, language, alternates, article = false }:
  { title: string; description: string; path: string; language: Language; alternates?: Record<string, string>; article?: boolean }): Metadata {
  const image = { url: siteUrl(shareImage), width: 1200, height: 630, alt: siteName };
  return {
    metadataBase: new URL(siteOrigin()), title, description,
    alternates: { canonical: siteUrl(path), languages: alternates && Object.fromEntries(Object.entries(alternates).map(([lang, url]) => [lang, siteUrl(url)])) },
    openGraph: { type: article ? "article" : "website", url: siteUrl(path), locale: language === "en" ? "en_US" : "pt_BR",
      alternateLocale: alternates ? [language === "en" ? "pt_BR" : "en_US"] : undefined,
      siteName, title, description, images: [image] },
    twitter: { card: "summary_large_image", title, description, images: [image] },
  };
}

export function breadcrumbs(items: ReadonlyArray<{ name: string; path: string }>) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map(({ name, path }, index) => ({
      "@type": "ListItem", position: index + 1, name, item: siteUrl(path),
    })),
  };
}
