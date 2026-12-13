import { publicHttps } from "./policy";
import type { Language } from "./i18n";

export const siteName = "Director RPG";
const officialOrigin = "https://director-rpg.vercel.app";
const officialRepository = "https://github.com/esancode/director-rpg";
export const sitemapPath = "/sitemap.xml";
export const localeHeader = "x-director-public-locale";
export const privatePaths = ["/estudio", "/entrar", "/entrada", "/mestre", "/demo", "/api"] as const;

export function siteOrigin() {
  return new URL(publicHttps(process.env.DIRECTOR_PUBLIC_URL) ?? officialOrigin).origin;
}

export function repositoryUrl() {
  return (publicHttps(process.env.DIRECTOR_REPOSITORY_URL) ?? officialRepository).replace(/\/$/, "");
}

export function siteUrl(path: string) {
  return new URL(path, siteOrigin()).href;
}

export function isIndexableHost(host: string | null) {
  return process.env.NODE_ENV === "production" &&
    (!process.env.VERCEL_ENV || process.env.VERCEL_ENV === "production") &&
    host?.toLowerCase() === new URL(siteOrigin()).host;
}

export function publicLanguage(path: string): Language | undefined {
  if (path === "/" || path === "/privacy" || path === "/guide") return "en";
  if (path === "/pt-br" || path === "/guia" || path === "/privacidade" ||
    path === "/guias" || path.startsWith("/guias/")) return "pt-BR";
}

export const homeAlternates = { en: "/", "pt-BR": "/pt-br", "x-default": "/" };
export const privacyAlternates = { en: "/privacy", "pt-BR": "/privacidade", "x-default": "/privacy" };
export const guideAlternates = { en: "/guide", "pt-BR": "/guia", "x-default": "/guide" };
