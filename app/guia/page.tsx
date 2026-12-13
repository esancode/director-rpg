import { GuideOverview } from "@/components/guide-overview";
import { publicMetadata } from "@/lib/seo";
import { guideAlternates } from "@/lib/site";

export const metadata = publicMetadata({
  title: "Guia do mestre no Director RPG",
  description: "Consulte o guia rápido do mestre para criar campanhas, editar overlays, enviar convites, organizar a trilha e compartilhar mapas.",
  path: "/guia", language: "pt-BR", alternates: guideAlternates,
});

export default function GuidePage() {
  return <GuideOverview language="pt-BR" />;
}
