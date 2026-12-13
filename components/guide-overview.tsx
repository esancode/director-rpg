import { Brand } from "@/components/brand";
import { translation, type Language } from "@/lib/i18n";
import { repositoryUrl } from "@/lib/site";

export function GuideOverview({ language }: { language: Language }) {
  const t = translation(language);
  const english = language === "en";
  const repository = repositoryUrl();
  return <main id="conteudo" className="public-document">
    <Brand href={english ? "/" : "/pt-br"} />
    <h1>{t("Guia do mestre")}</h1>
    <p>
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages -- load the Portuguese document language when navigating from English */}
      <a href="/guias" hrefLang="pt-BR">{english ? "Browse step-by-step guides in Portuguese" : "Veja os guias passo a passo"}</a>
    </p>
    <ol>
      <li>{t("Abra o ")}<a href="/estudio">{t("estúdio")}</a>{t(". No seletor da barra superior, use ")}<strong>{t("Nova campanha")}</strong>{t(" ou explore os três overlays de O Outro Lado.")}</li>
      <li>{t("Em ")}<strong>Overlays</strong>{t(", importe um PNG, JPG ou WebP. Para uma moldura transparente, escolha ")}<strong>{t("Usar como moldura")}</strong>{t(". Em ")}<strong>{t("Editar posições")}</strong>{t(", desenhe as câmeras e vincule cada região a um espaço.")}</li>
      <li>{t("Inicie a sessão e copie os convites no painel ")}<strong>{t("Jogadores")}</strong>{t(". Aprove os pedidos. Cada pessoa pode testar os dispositivos e escolher quando transmitir. Em ")}<strong>{t("Configurações")}</strong>{t(", copie ou revogue o link de espectador.")}</li>
      <li>{t("Em ")}<strong>{t("Direção Sonora")}</strong>{t(", importe MP3, WAV ou OGG. Ao trocar de faixa, o crossfade mistura a saída e a entrada. Um link direto público precisa aceitar CORS. Faixas do YouTube exigem áudio autorizado vinculado para tocar na sessão.")}</li>
      <li>{t("Clique em um card de ")}<strong>{t("Cenas")}</strong>{t(" para mudar o overlay. Use o menu do card para configurar música e transição da cena completa.")}</li>
      <li>{t("No editor, insira um tabletop e configure sua capa. Em ")}<strong>{t("Overlay Atual")}</strong>{t(", compartilhe a aba e use ")}<strong>{t("Ocultar tabletop")}</strong>{t(" enquanto prepara o mapa.")}</li>
    </ol>
    <h2>{t("Se algo falhar")}</h2>
    <p>{t("Para liberar dispositivos, use HTTPS ou localhost e confira as permissões do navegador. Se o convite expirar, peça outro ao mestre. Se o site do mapa bloquear a incorporação, use o compartilhamento de aba.")}</p>
    <h2 id="hospedagem">{t("Hospedagem própria")}</h2>
    <p>{t("O Director RPG usa Next.js, Supabase para contas e armazenamento e LiveKit para chamadas. Cada instalação pode configurar seus próprios serviços e limites. Provedores gerenciados podem cobrar conforme o uso.")}</p>
    <p><a href={repository + "/blob/main/docs/HOSPEDAGEM.md"} hrefLang="pt-BR">{english ? "Open the operator documentation (PT-BR)" : "Abra a documentação operacional"}</a></p>
    <h2 id="codigo">{t("Código-fonte")}</h2>
    <p><a href={repository}>{t("Abra o repositório")}</a>{t(" para consultar o README, o guia de hospedagem e as regras de contribuição.")}</p>
    <p><a href={english ? "/privacy" : "/privacidade"}>{t("Leia sobre privacidade na sessão")}</a>.</p>
    <p><a href={english ? "/guia" : "/guide"} lang={english ? "pt-BR" : "en"}>{english ? "Português" : "English"}</a></p>
  </main>;
}
