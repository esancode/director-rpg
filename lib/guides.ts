type GuideSection = { heading: string; text: string; steps?: readonly string[] };
type GuideImage = { src: string; width: number; height: number; alt: string };
export type Guide = {
  slug: string;
  title: string;
  shortTitle: string;
  description: string;
  answer: string;
  image?: GuideImage;
  sections: readonly GuideSection[];
  related: readonly string[];
  action: { href: string; label: string };
};

const demoOverlay = { src: "/capturas/guias/palco.webp", width: 645, height: 395,
  alt: "Prévia do estúdio do Director RPG com quatro regiões de câmera ao redor do título da campanha." };
const playerPanel = { src: "/capturas/guias/jogadores.webp", width: 278, height: 395,
  alt: "Painel Jogadores do Director RPG com quatro espaços de câmera e o botão Convidar Jogador." };

export const guides = [
  {
    slug: "como-mestrar-rpg-online",
    title: "Como mestrar RPG de mesa online",
    shortTitle: "Prepare sua primeira mesa online",
    description: "Prepare uma campanha, teste câmeras e microfones, organize mapas e abra sua primeira sessão online com o Director RPG.",
    answer: "Comece por uma composição simples com espaço para o grupo e um mapa para a primeira cena. Antes de narrar, abra a sessão, envie os convites e separe alguns minutos para testar voz, câmera e volume com pelo menos um jogador.",
    image: demoOverlay,
    sections: [
      { heading: "Prepare só o que vai usar", text: "Para uma primeira sessão, uma composição de conversa e outra para o mapa costumam bastar. Na demonstração do Director, use a campanha O Outro Lado para ver três composições organizadas para situações diferentes.",
        steps: ["Na barra superior, abra Campanha → Nova campanha para montar seu próprio espaço.", "Em Overlays, crie uma composição ou importe um PNG, JPG ou WebP e abra Editar posições.", "No editor, adicione uma região por câmera e um tabletop para o mapa que você quer compartilhar."] },
      { heading: "Abra a sessão e faça um ensaio", text: "Na instalação online, entre na conta de mestre, inicie a sessão e use o painel Jogadores para copiar um convite individual. O convidado pode testar as entradas no navegador. Aprove a solicitação no painel do mestre e confirme que os dois se ouvem antes de enviar os demais links." },
      { heading: "Exemplo de abertura", text: "Para começar numa taverna, deixe as câmeras visíveis e prepare uma faixa de ambiente com volume baixo. Quando o grupo decidir sair, mostre o mapa ou ative a cena de exploração. Se o mapa exigir autenticação ou bloquear a incorporação, compartilhe a aba do navegador." },
    ],
    related: ["como-criar-overlay-para-rpg", "como-jogar-rpg-online-sem-cadastro", "como-transmitir-rpg-de-mesa"],
    action: { href: "/demo", label: "Explorar a campanha de exemplo" },
  },
  {
    slug: "como-criar-overlay-para-rpg",
    title: "Como criar um overlay para RPG e organizar as câmeras",
    shortTitle: "Crie overlays e posicione as câmeras",
    description: "Monte um overlay de RPG no editor visual, coloque câmeras atrás de uma moldura transparente e prepare composições para sua campanha.",
    answer: "Importe uma imagem como fundo ou moldura e desenhe as regiões de câmera no editor visual. Cada região pode ser redimensionada e vinculada ao mestre ou a um espaço de jogador.",
    image: demoOverlay,
    sections: [
      { heading: "Fundo ou moldura", text: "Um fundo fica atrás das câmeras. Uma moldura sobreposta pode ter áreas transparentes que deixam o vídeo aparecer. Use formatos PNG, JPG ou WebP compatíveis. PNG ou WebP são opções quando é preciso preservar transparência.",
        steps: ["Abra Overlays → Importar overlay e indique se a imagem fica atrás ou na frente das câmeras.", "Em Editar posições, selecione Câmera e arraste para desenhar a região. Redimensione pelos cantos.", "Nas propriedades, vincule a região a um espaço de jogador. Use Câmera do mestre se quiser dar ao narrador uma área dedicada."] },
      { heading: "Ajuste o enquadramento", text: "Use Preencher quando quiser ocupar toda a região, com possível recorte do vídeo. Use Conter para preservar todo o quadro. Ajuste o foco horizontal ou vertical se o rosto ficar deslocado. Uma imagem alternativa pode ocupar a região quando a câmera estiver indisponível." },
      { heading: "Exemplo com duas composições", text: "Para investigação, deixe uma área grande para o mapa e câmeras menores nas laterais. Duplique o overlay para uma conversa e amplie as câmeras. Confira as duas composições na prévia e guarde ambas na campanha para alternar durante o jogo." },
    ],
    related: ["como-criar-cenas-para-rpg", "como-transmitir-rpg-de-mesa", "como-mestrar-rpg-online"],
    action: { href: "/demo", label: "Testar o editor de overlay" },
  },
  {
    slug: "como-transmitir-rpg-de-mesa",
    title: "Como transmitir RPG de mesa com câmeras e mapas",
    shortTitle: "Compartilhe a sessão com espectadores",
    description: "Separe convites de jogadores e espectadores, compartilhe a aba do mapa e organize a transmissão da mesa no navegador.",
    answer: "Inicie uma sessão online, monte a composição e use um link de espectador para quem só vai assistir. O mestre controla quando a aba do mapa aparece e pode manter os convites dos jogadores separados.",
    image: playerPanel,
    sections: [
      { heading: "Confira a transmissão antes de abrir o link", text: "A transmissão da sessão usa LiveKit. Na instalação hospedada, entre como mestre pelo navegador em HTTPS. Abra uma sala e ative os dispositivos no painel Mídia do mestre. Para ver sua câmera no overlay, vincule uma região a Mestre no editor." },
      { heading: "Mostre a aba do mapa na hora certa", text: "Selecione a região tabletop no editor e use o modo Compartilhar aba. Escolha a aba do mapa no seletor do navegador. Se quiser preparar o próximo ambiente sem mostrá-lo, use Ocultar tabletop no painel Overlay Atual. Ao reexibir, a mesma captura pode ser reutilizada enquanto permanecer ativa." },
      { heading: "Exemplo para uma sessão com público", text: "Envie os convites individuais aos jogadores. Em Configurações → Espectadores, copie o link para quem só vai assistir. Teste a visão de espectador antes de distribuir o link. O limite de vagas depende da instalação e o mestre pode revogar o acesso. Uma transmissão para outra plataforma, como uma live pública, exige um fluxo externo, por exemplo a captura de janela no OBS." },
    ],
    related: ["como-jogar-rpg-online-sem-cadastro", "como-criar-overlay-para-rpg", "como-hospedar-director-rpg"],
    action: { href: "/estudio", label: "Abrir o estúdio para criar uma sessão" },
  },
  {
    slug: "como-colocar-musica-no-rpg",
    title: "Como colocar música e efeitos sonoros no RPG online",
    shortTitle: "Monte a trilha sonora da sua mesa",
    description: "Importe áudio autorizado, regule o volume e use crossfade e pausa com fade para manter o ritmo da narração.",
    answer: "Use a Direção Sonora para importar MP3, WAV ou OGG, ajustar o volume por faixa e trocar de música com crossfade. Efeitos curtos podem entrar na mesma biblioteca como arquivos de áudio e ser tocados como faixas.",
    image: { src: "/capturas/guias/mixer.webp", width: 1206, height: 251,
      alt: "Direção Sonora do Director RPG com biblioteca, volume geral, pausa, fade e controle de crossfade." },
    sections: [
      { heading: "Adicione suas faixas", text: "Abra Adicionar música e escolha um arquivo autorizado ou um link HTTPS direto de áudio que aceite CORS. Se o link só abre uma página de reprodução, ele pode não servir áudio ao mixer. Um link do YouTube registra a origem, mas para tocar na sessão é preciso vincular um arquivo ou link direto autorizado." },
      { heading: "Prepare os volumes e as transições", text: "Ajuste o volume por faixa antes da mesa e use o volume geral para equilibrar o conjunto. Em uma sessão online, os participantes controlam música e vozes separadamente. Configure a duração do crossfade para misturar a faixa que sai com a que entra. A pausa e a retomada usam fades curtos.",
        steps: ["Organize as faixas em listas por situação, como exploração e combate.", "Inicie a sessão e teste uma mudança com um convidado.", "Se usar efeitos curtos, mantenha uma lista fácil de acessar com os arquivos que você tem direito de usar."] },
      { heading: "Exemplo de exploração", text: "Comece com um ambiente de floresta em volume baixo. Ao revelar uma ameaça, troque para uma faixa de tensão com alguns segundos de crossfade. Para uma fala importante, pause com fade ou reduza o volume geral da música." },
    ],
    related: ["como-criar-cenas-para-rpg", "como-mestrar-rpg-online"],
    action: { href: "/demo", label: "Conhecer a Direção Sonora" },
  },
  {
    slug: "como-criar-cenas-para-rpg",
    title: "Como criar cenas e transições para RPG online",
    shortTitle: "Alterne cenas durante a narração",
    description: "Salve composições por campanha, associe uma trilha à cena e escolha entre corte, fade e dissolve.",
    answer: "Crie um overlay para cada situação importante. No menu da cena, escolha a música e a transição. Na sessão, use Ativar cena completa quando quiser aplicar o visual e a trilha juntos.",
    image: { src: "/capturas/guias/cenas.webp", width: 1206, height: 124,
      alt: "Faixa de cenas da campanha O Outro Lado com as composições Principal, Protagonista e Investigação." },
    sections: [
      { heading: "Planeje a sequência de composições", text: "Na área Cenas, organize os overlays na ordem em que espera usá-los. Dê nomes que ajudem durante a narração. Para reaproveitar posições das câmeras, duplique o overlay e edite só as camadas que mudam." },
      { heading: "Associe música e escolha a transição", text: "Use Música e transição no menu da cena. Corte troca a composição de imediato, fade escurece durante a mudança e dissolve mistura as duas composições. É possível manter a trilha atual ou escolher uma música da campanha. Para que a faixa toque, ela precisa de áudio compatível na biblioteca." },
      { heading: "Exemplo entre duas cenas", text: "Use um dissolve curto entre a composição de conversa e a de exploração. Para revelar um inimigo, experimente um corte que acompanha a narração. Se quiser antecipar só o visual, selecione o overlay. Para aplicar a combinação preparada de visual e som, use Ativar cena completa." },
    ],
    related: ["como-criar-overlay-para-rpg", "como-colocar-musica-no-rpg", "como-mestrar-rpg-online"],
    action: { href: "/demo", label: "Explorar as composições da demo" },
  },
  {
    slug: "como-jogar-rpg-online-sem-cadastro",
    title: "Como jogar ou assistir RPG online por convite",
    shortTitle: "Entre por link sem criar conta",
    description: "Saiba como entrar no Director RPG como jogador ou espectador, testar seus dispositivos e lidar com convites expirados.",
    answer: "Abra o convite enviado pelo mestre no navegador. Jogadores informam um nome e aguardam aprovação. Espectadores usam um link separado e entram quando houver vaga. Ambos dispensam cadastro.",
    image: playerPanel,
    sections: [
      { heading: "Escolha suas entradas antes de jogar", text: "No convite de jogador, teste a câmera e o microfone. Selecione o dispositivo desejado e confira o nível de áudio. Você pode escolher se quer entrar com cada dispositivo ligado e ajustar isso depois na chamada." },
      { heading: "Se você só vai assistir", text: "Peça o link de espectador ao mestre. Use os controles de volume para equilibrar vozes e música no seu navegador. Se o limite de espectadores tiver sido atingido, fale com o mestre sobre a disponibilidade da sala." },
      { heading: "Se o acesso falhar", text: "Veja se o site tem permissão para usar seus dispositivos e abra o link completo por HTTPS. Se o convite expirou, foi revogado ou a sessão terminou, peça outro ao mestre. Se o vídeo estiver indisponível, teste o dispositivo no navegador e feche outras abas que possam estar usando a câmera.",
        steps: ["Confirme com o mestre se recebeu um convite de jogador ou de espectador.", "Se você enviou um pedido de entrada, aguarde a aprovação.", "Em caso de dúvida sobre a interface, explore o modo de demonstração sem entrar numa sessão."] },
    ],
    related: ["como-transmitir-rpg-de-mesa", "como-mestrar-rpg-online"],
    action: { href: "/demo", label: "Ver a demonstração sem cadastro" },
  },
  {
    slug: "como-hospedar-director-rpg",
    title: "Como instalar e hospedar o Director RPG",
    shortTitle: "Hospede na sua infraestrutura",
    description: "Entenda o que o Docker Compose executa, como preparar Supabase e LiveKit e o que conferir antes de abrir sessões online.",
    answer: "Você pode testar o estúdio local com Node e npm. Para sessões online, hospede a aplicação Next.js em HTTPS, prepare o Supabase para contas e arquivos e configure um servidor LiveKit para áudio e vídeo.",
    sections: [
      { heading: "Comece pelo modo local", text: "Clone o repositório oficial, use Node.js 22.22 ou superior e rode npm ci e npm run dev. Abra localhost:3000/demo para usar o editor e explorar a campanha modelo. Nesse modo as edições ficam no navegador, e você pode avaliar o estúdio antes de configurar a infraestrutura." },
      { heading: "Configure uma instalação online", text: "O Compose do projeto executa o app e pode subir o LiveKit opcionalmente. O Supabase roda à parte. Use o guia operacional do repositório antes de alterar instalações existentes, especialmente para backup e migrações.",
        steps: ["Em um projeto Supabase novo, aplique supabase/schema.sql e depois a migração da beta. Configure autenticação, confirmação por e-mail e buckets privados.", "Preencha as variáveis de servidor no ambiente da instalação. Defina DIRECTOR_PUBLIC_URL com a origem HTTPS exata e mantenha as chaves de serviço e LiveKit no servidor.", "Suba a aplicação com Docker Compose atrás de um proxy HTTPS ou faça o deploy na Vercel. Configure a URL segura do LiveKit conforme o seu ambiente."] },
      { heading: "Exemplo de validação antes de convidar a mesa", text: "Crie uma conta de teste, importe uma imagem, abra uma sessão e peça a um convidado para entrar por outra rede. Confirme que ele ouve música, vê câmeras e recebe a composição correta. Acompanhe espaço de arquivos, tráfego e entrega de e-mail conforme os serviços escolhidos." },
    ],
    related: ["como-mestrar-rpg-online", "como-transmitir-rpg-de-mesa"],
    action: { href: "/guia#hospedagem", label: "Abrir a documentação de hospedagem" },
  },
] as const satisfies readonly Guide[];

export const guidePath = (slug: string) => "/guias/" + slug;
