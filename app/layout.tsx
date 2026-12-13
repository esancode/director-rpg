import type { Metadata } from "next";
import { ptBR } from "@/lib/i18n";
import "./styles.css";

export const metadata: Metadata = {
  title: "Director RPG",
  description: "Direção audiovisual para RPG de mesa.",
};

export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang={ptBR.language}><body>{children}</body></html>;
}
