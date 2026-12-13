import type { Language } from "./i18n";

export const marketing: Record<Language, {
  title: string;
  intro: string;
  benefits: readonly (readonly [string, string, string])[];
  faq: readonly (readonly [string, string])[];
}> = {
  "pt-BR": {
    title: "Director RPG — Software gratuito para mestrar RPG online",
    intro: "O Director RPG é um estúdio gratuito, de código aberto e sem anúncios para dirigir sessões de RPG de mesa online. O mestre prepara overlays, organiza câmeras, controla trilhas e mostra mapas no mesmo painel.",
    benefits: [
      ["Monte seu próprio overlay", "Importe um fundo ou uma moldura transparente. Desenhe e redimensione as regiões de câmera e mapa no editor visual e salve composições diferentes para a mesma campanha.", "/guias/como-criar-overlay-para-rpg"],
      ["Controle a trilha sonora da mesa", "Coloque um ambiente de floresta ao fundo, baixe o volume sob a narração e passe para outra faixa com crossfade. Os convidados ajustam o volume das vozes e da música separadamente.", "/guias/como-colocar-musica-no-rpg"],
      ["Mude de cena durante a história", "Separe conversa, exploração e combate em cenas. Ao ativar uma cena, o mestre pode aplicar a composição, a trilha associada e uma transição visual.", "/guias/como-criar-cenas-para-rpg"],
      ["Convide a mesa por link", "Abra a sessão, envie convites individuais e aprove os jogadores. Espectadores usam um link separado, e nenhum dos dois precisa criar conta.", "/guias/como-jogar-rpg-online-sem-cadastro"],
    ],
    faq: [
      ["O que é o Director RPG?", "É um estúdio no navegador para a direção audiovisual de RPG de mesa. O foco é compor o que a mesa vê e ouve enquanto o mestre narra."],
      ["O Director RPG é gratuito?", "Sim. A versão pública é gratuita, sem anúncios, com licença MIT. Ao hospedar sua própria instalação, você assume os custos dos serviços que escolher."],
      ["Preciso instalar um programa ou criar uma conta?", "A demonstração abre no navegador sem instalar nada e sem cadastro. Para criar sessões na instalação pública, o mestre precisa de uma conta com e-mail confirmado."],
      ["Jogadores e espectadores precisam de conta?", "Não. Jogadores entram com o convite individual, informam um nome e aguardam aprovação. Espectadores entram pelo link de espectador quando houver vaga."],
      ["Posso criar meus próprios overlays?", "Sim. Importe PNG, JPG ou WebP como fundo ou moldura e posicione câmeras, imagens e mapas no editor visual. Uma campanha pode guardar vários overlays."],
      ["Posso trocar de cena no meio da sessão?", "Sim. Você pode trocar a composição por corte, fade ou dissolve. A opção de ativar a cena completa aplica a composição e a trilha que você configurou."],
      ["Como funcionam as câmeras dos jogadores?", "O mestre vincula cada região de câmera a um espaço. Quem entra pelo convite pode testar câmera e microfone, ajustar as entradas e escolher se quer transmitir ao entrar."],
      ["Dá para usar músicas e efeitos sonoros?", "O mixer importa MP3, WAV e OGG e aceita links diretos compatíveis. Você pode importar efeitos como arquivos de áudio e reproduzi-los como faixas. A biblioteca oferece reprodução, volume, repetição e transições de áudio."],
      ["Preciso do OBS para transmitir?", "Para convidados da sessão, o Director transmite no navegador. Se quiser enviar a sessão a outro serviço, você pode configurar a captura de janela no OBS."],
      ["Posso usar o Discord junto com o Director?", "Você pode combinar horários e compartilhar convites pelo Discord. Câmeras, voz e trilha do Director são controladas no navegador."],
      ["Funciona com D&D, Ordem Paranormal e outros sistemas?", "Sim. Você escolhe o sistema da mesa e prepara seus próprios mapas, títulos e overlays. O Director RPG é um projeto independente."],
      ["Qual a diferença para uma mesa virtual tradicional?", "O Director controla a apresentação da sessão. Para movimentar fichas ou tokens, mantenha sua mesa virtual em outra aba e compartilhe o mapa quando quiser mostrá-lo."],
      ["Existe limite de jogadores ou espectadores?", "Os limites são configurados pelo operador da instalação. A vaga de câmera de um jogador ocupa um convite aprovado, e os espectadores usam vagas separadas."],
      ["Posso usar pelo celular?", "As telas se adaptam ao celular. Teste as permissões de câmera e microfone no seu navegador. Para editar overlays e compartilhar abas, priorize um computador com os recursos de captura necessários."],
      ["Posso hospedar em meu próprio servidor?", "Sim. O Docker Compose roda o estúdio e pode executar o LiveKit. O Supabase para contas, campanhas e arquivos é configurado separadamente."],
      ["Onde está o código-fonte?", "O link Ver código-fonte nesta página abre o repositório oficial no GitHub, com código sob licença MIT, instruções de instalação e contribuição."],
    ],
  },
  en: {
    title: "Director RPG — Free software for running tabletop RPGs online",
    intro: "Director RPG is a free, open-source, ad-free studio for running online tabletop RPG sessions. Game masters can build overlays, arrange cameras, mix music, and share maps from one control panel.",
    benefits: [
      ["Build your own overlay", "Import a background or transparent frame, then draw and resize camera and map regions. Save different layouts for the same campaign.", "/guias/como-criar-overlay-para-rpg"],
      ["Mix your session’s soundtrack", "Set a low volume under narration and crossfade into the next track. Guests can adjust voices and music independently.", "/guias/como-colocar-musica-no-rpg"],
      ["Switch scenes as the story moves", "Set up separate scenes for conversations, exploration, and combat. Activate a layout with its associated music and visual transition.", "/guias/como-criar-cenas-para-rpg"],
      ["Invite your group with a link", "Start a session, send individual invites, and approve players. Spectators use a separate link. Neither group needs an account.", "/guias/como-jogar-rpg-online-sem-cadastro"],
    ],
    faq: [
      ["What is Director RPG?", "It’s a browser studio for the audiovisual side of a tabletop RPG session. The GM controls what the group sees and hears."],
      ["Is it free?", "Yes. The public version is free and ad-free. The code is MIT-licensed. Operators who self-host cover the infrastructure they choose."],
      ["Do I need to install anything or create an account?", "The browser demo opens without an account or installation. To host an online session on the public site, the GM needs an account with a confirmed email address."],
      ["How do players and spectators join?", "Players use individual invites, enter a name, and wait for GM approval. Spectators use a separate link while seats are available. Neither needs an account."],
      ["Can I use my own overlays and audio files?", "Yes. Import PNG, JPG, or WebP images and arrange the layers in the visual editor. The mixer accepts MP3, WAV, OGG, and compatible direct links, with per-track volume, looping, and fades."],
      ["Can I use it with D&D or another game system?", "Yes. You choose the game system and bring your own visual and audio assets. You can share a separate tabletop tab for maps and tokens."],
      ["Does it require OBS or Discord?", "Director handles the session’s audio, video, and invites in the browser. You can send invites through Discord, or use OBS window capture as a separate workflow."],
      ["What are the device requirements?", "Use a browser with camera and microphone permissions and HTTPS for online sessions. The interface adapts to mobile. A desktop browser is preferable for overlay editing and tab capture."],
      ["Can I self-host it?", "Yes. The official GitHub repository contains the source, Docker Compose configuration, and setup guide for Supabase and LiveKit."],
    ],
  },
};
