import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { guidePath, guides } from "@/lib/guides";
import { guideAlternates, homeAlternates, isIndexableHost, privacyAlternates, siteUrl } from "@/lib/site";

function localized(paths: Record<string, string>): MetadataRoute.Sitemap {
  const languages = Object.fromEntries(Object.entries(paths).map(([language, path]) => [language, siteUrl(path)]));
  return [...new Set(Object.values(languages))].map(url => ({ url, alternates: { languages } }));
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  if (!isIndexableHost((await headers()).get("host"))) return [];
  return [
    ...localized(homeAlternates), ...localized(guideAlternates), ...localized(privacyAlternates),
    { url: siteUrl("/guias") },
    ...guides.map(guide => ({ url: siteUrl(guidePath(guide.slug)) })),
  ];
}
