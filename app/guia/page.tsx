import Link from "next/link";
import { connection } from "next/server";
import { Brand } from "@/components/brand";
import { publicHttps } from "@/lib/policy";

export default async function GuidePage() {
  await connection();
  const repository = publicHttps(process.env.DIRECTOR_REPOSITORY_URL);
  return <main id="conteudo" className="public-document">
    <Brand href="/" />
    <h1>Guia do mestre</h1>
    <ol>
      <li>Abra o <Link href="/estudio">estúdio</Link>. No seletor da barra superior, use <strong>Nova campanha</strong> ou explore os três overlays de O Outro Lado.</li>
      <li>Em <strong>Overlays</strong>, importe um PNG, JPG ou WebP. Para uma moldura transparente, escolha <strong>Usar como moldura</strong>. Em <strong>Editar posições</strong>, desenhe as câmeras e vincule cada região a um espaço.</li>
      <li>Inicie a sessão e copie os convites no painel <strong>Jogadores</strong>. Aprove os pedidos. Cada pessoa pode testar os dispositivos e escolher quando transmitir. Em <strong>Configurações</strong>, copie ou revogue o link de espectador.</li>
      <li>Em <strong>Direção Sonora</strong>, importe MP3, WAV ou OGG. Ao trocar de faixa, o crossfade mistura a saída e a entrada. Um link direto público precisa aceitar CORS. Faixas do YouTube exigem áudio autorizado vinculado para tocar na sessão.</li>
      <li>Clique em um card de <strong>Cenas</strong> para mudar o overlay. Use o menu do card para configurar música e transição da cena completa.</li>
      <li>No editor, insira um tabletop e configure sua capa. Em <strong>Overlay Atual</strong>, compartilhe a aba e use <strong>Ocultar tabletop</strong> enquanto prepara o mapa.</li>
    </ol>
    <h2>Se algo falhar</h2>
    <p>Para liberar dispositivos, use HTTPS ou localhost e confira as permissões do navegador. Se o convite expirar, peça outro ao mestre. Se o site do mapa bloquear a incorporação, use o compartilhamento de aba.</p>
    <h2 id="hospedagem">Hospedagem própria</h2>
    <p>O Director RPG usa Next.js, Supabase para contas e armazenamento e LiveKit para chamadas. Cada instalação pode configurar seus próprios serviços e limites. Provedores gerenciados podem cobrar conforme o uso.</p>
    <h2 id="codigo">Código-fonte</h2>
    {repository ? <p><a href={repository}>Abra o repositório</a> para consultar o README, o guia de hospedagem e as regras de contribuição.</p>
      : <p>O endereço do repositório público será exibido aqui após a publicação pelo mantenedor.</p>}
    <p><Link href="/privacidade">Leia sobre privacidade na sessão</Link>.</p>
  </main>;
}
