import type { Metadata } from "next";
import { LanguageProvider } from "@/components/language";
import { translation } from "@/lib/i18n";
import { readLanguage } from "@/lib/locale";
import { publicHttps } from "@/lib/policy";
import "./styles.css";

const title = "Director RPG";
const image = {
  url: "/brand/open-graph.png",
  width: 1200,
  height: 630,
};

export async function generateMetadata(): Promise<Metadata> {
  const language = await readLanguage();
  const t = translation(language);
  const description = t("Estúdio gratuito e de código aberto para direção audiovisual de RPG de mesa.");
  const socialImage = { ...image, alt: `${title}. ${t("Você conta a história. O Director cuida da experiência.")}` };
  return {
    metadataBase: new URL(publicHttps(process.env.DIRECTOR_PUBLIC_URL) ?? "https://director-rpg.vercel.app"),
    title,
    description,
    openGraph: { type: "website", locale: language === "en" ? "en_US" : "pt_BR", siteName: title, title, description, images: [socialImage] },
    twitter: { card: "summary_large_image", title, description, images: [socialImage] },
  };
}

export default async function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  const language = await readLanguage();
  return <html lang={language}><body><LanguageProvider initial={language}>{children}</LanguageProvider></body></html>;
}
