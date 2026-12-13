import type { MetadataRoute } from "next";
import { headers } from "next/headers";
import { isIndexableHost, sitemapPath, siteUrl } from "@/lib/site";

export default async function robots(): Promise<MetadataRoute.Robots> {
  if (process.env.NODE_ENV !== "production") {
    return { rules: { userAgent: "*", disallow: "/" } };
  }
  // Let crawlers receive the noindex headers on private and preview responses.
  const rules = { userAgent: "*", allow: "/" };
  if (!isIndexableHost((await headers()).get("host"))) {
    return { rules };
  }
  return { rules, sitemap: siteUrl(sitemapPath) };
}
