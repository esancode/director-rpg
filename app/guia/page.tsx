import Link from "next/link";
import { connection } from "next/server";
import { Brand } from "@/components/brand";
import { publicHttps } from "@/lib/policy";
import { getTranslation } from "@/lib/locale";

export default async function GuidePage() {
  const t = await getTranslation();
  await connection();
  const repository = publicHttps(process.env.DIRECTOR_REPOSITORY_URL);
  return <main id="conteudo" className="public-document">
    <Brand href="/" />
    <h1>{t("Guia do mestre")}</h1>
    <ol>
      <li>{t("Abra o ")}<Link href="/estudio">{t("estúdio")}</Link>{t(". No seletor da barra superior, use ")}<strong>{t("Nova campanha")}</strong>{t(" ou explore os três overlays de O Outro Lado.")}</li>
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
    <h2 id="codigo">{t("Código-fonte")}</h2>
    {repository ? <p><a href={repository}>{t("Abra o repositório")}</a>{t(" para consultar o README, o guia de hospedagem e as regras de contribuição.")}</p>
      : <p>{t("O endereço do repositório público será exibido aqui após a publicação pelo mantenedor.")}</p>}
    <p><Link href="/privacidade">{t("Leia sobre privacidade na sessão")}</Link>.</p>
  </main>;
}
