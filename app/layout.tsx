import type { Metadata } from "next";
import { LanguageProvider } from "@/components/language";
import { readLanguage, readPublicLanguage } from "@/lib/locale";
import { siteName, siteOrigin } from "@/lib/site";
import "./styles.css";

const googleVerification = process.env.DIRECTOR_GOOGLE_VERIFICATION?.trim();
const bingVerification = process.env.DIRECTOR_BING_VERIFICATION?.trim();
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: siteName,
  applicationName: siteName,
  verification: { google: googleVerification, other: bingVerification ? { "msvalidate.01": bingVerification } : undefined },
};

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const publicLanguage = await readPublicLanguage();
  const language = publicLanguage ?? await readLanguage();
  return <html lang={language}><body>
    {publicLanguage ? children : <LanguageProvider initial={language}>{children}</LanguageProvider>}
  </body></html>;
}
