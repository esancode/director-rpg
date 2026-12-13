import type { Metadata } from "next";
import { ptBR } from "@/lib/i18n";
import { publicHttps } from "@/lib/policy";
import "./styles.css";

const title = "Director RPG";
const description = "Estúdio gratuito e de código aberto para direção audiovisual de RPG de mesa.";
const socialImage = {
  url: "/brand/open-graph.png",
  width: 1200,
  height: 630,
  alt: `${title}. ${ptBR.publicHome.tagline}`,
};

export const metadata: Metadata = {
  metadataBase: new URL(publicHttps(process.env.DIRECTOR_PUBLIC_URL) ?? "https://director-rpg.vercel.app"),
  title,
  description,
  openGraph: { type: "website", locale: "pt_BR", siteName: title, title, description, images: [socialImage] },
  twitter: { card: "summary_large_image", title, description, images: [socialImage] },
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang={ptBR.language}><body>{children}</body></html>;
}
