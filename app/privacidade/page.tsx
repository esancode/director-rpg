import { PrivacyDocument } from "@/components/privacy-document";
import { publicMetadata } from "@/lib/seo";
import { privacyAlternates } from "@/lib/site";

export const metadata = publicMetadata({
  title: "Privacidade nas sessões | Director RPG",
  description: "Entenda como o Director RPG trata contas, convites, câmeras, mapas e arquivos em sessões de RPG online.",
  path: "/privacidade", language: "pt-BR", alternates: privacyAlternates,
});

export default function PrivacyPage() {
  return <PrivacyDocument language="pt-BR" />;
}
