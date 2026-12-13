import { guidePath, guides } from "@/lib/guides";
import { marketing } from "@/lib/public-content";
import { isIndexableHost, repositoryUrl, siteUrl } from "@/lib/site";

export function GET(request: Request) {
  if (!isIndexableHost(request.headers.get("host"))) return new Response(null, { status: 404 });
  const repository = repositoryUrl();
  const content = [
    "# Director RPG", "", "> " + marketing["pt-BR"].intro, "",
    "A versão pública é gratuita e usa licença MIT. O mestre precisa de uma conta para sessões online. Jogadores e espectadores entram com convites. A interface está disponível em inglês e português brasileiro.", "",
    "## Páginas públicas", "",
    "- [Página oficial em português](" + siteUrl("/pt-br") + "): funcionalidades, requisitos e perguntas frequentes.",
    "- [English homepage](" + siteUrl("/") + "): product overview and frequently asked questions.",
    "- [Guias de RPG online](" + siteUrl("/guias") + "): preparação, áudio, vídeo e convites.",
    "- [Guia rápido do mestre](" + siteUrl("/guia") + "): primeiros passos e documentação.",
    "- [Privacidade nas sessões](" + siteUrl("/privacidade") + "): contas e tratamento de arquivos e mídia.", "",
    "## Tutoriais", "",
    ...guides.map(guide => "- [" + guide.title + "](" + siteUrl(guidePath(guide.slug)) + "): " + guide.description),
    "", "## Código e hospedagem", "",
    "- [Repositório oficial](" + repository + "): fonte, licença e contribuições.",
    "- [Documentação de instalação](" + repository + "/blob/main/docs/HOSPEDAGEM.md): Supabase, LiveKit, HTTPS e Docker Compose.", "",
  ].join("\n");
  return new Response(content, { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
