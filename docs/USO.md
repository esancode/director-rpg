# Guia do mestre

## Primeiros passos

Entre no estúdio com sua conta ou abra a demonstração local para testar o editor. A campanha exemplo tem os overlays Principal, Protagonista e Investigação. Em **Campanha → Nova campanha**, crie uma composição do zero. Se quiser remover o exemplo, crie outra campanha primeiro e depois use **Gerenciar campanhas**.

## Overlays e câmeras

Em **Overlays**, importe um PNG, JPG ou WebP ou use **Novo overlay**. Se a imagem PNG tiver recortes transparentes, escolha **Usar como moldura**. Em **Editar posições**, desenhe as câmeras e escolha o espaço do participante no painel de propriedades. A geometria pertence à composição. Os espaços e os convidados pertencem à campanha e à sessão.

## Convites e dispositivos

Inicie uma sessão. Em **Jogadores**, selecione um espaço e copie o convite individual. Aprove o pedido quando aparecer. O convidado pode testar câmera e microfone antes de entrar e marcar se deseja transmiti-los ao ser aprovado. Na chamada, os ícones da barra flutuante permitem ligar, desligar e espelhar a câmera. Os volumes de voz e música são independentes.

Para espectadores, copie o link em **Configurações**. O espectador recebe o palco e o som, sem transmitir seus próprios dispositivos. Para bloquear novas entradas, revogue o link. Para liberar a conexão no navegador do convidado, use **Sair da sessão**.

## Trilhas e cenas

Abra **Adicionar música** e escolha arquivo ou link direto HTTPS para MP3, WAV ou OGG. O link precisa servir áudio diretamente, aceitar CORS e estar disponível sem credenciais. Uma URL do YouTube identifica a faixa e sua origem. Para tocar no mixer, use **Vincular áudio à sessão** e selecione áudio autorizado. Defina o volume da faixa, repetição e crossfade. A pausa e a retomada incluem fades curtos.

Clique no card para mudar apenas o overlay. No menu da composição, use **Música e transição** e depois **Ativar cena completa** para aplicar também o áudio escolhido. Mudar o overlay conserva as trilhas da sessão.

## Tabletop

No editor, crie uma região de tabletop. Incorpore uma URL pública HTTPS se o serviço aceitar iframe ou escolha **Compartilhar aba**. Configure **Capa do tabletop** selecionando uma imagem da biblioteca ou importando uma nova. Ao ocultar no painel **Overlay Atual**, os convidados veem essa capa e a publicação da tela sai do LiveKit. Reexiba sem abrir novamente o seletor enquanto a captura original estiver ativa.

## Se algo falhar

- Permissão negada: revise os controles do navegador e do sistema operacional. Câmeras físicas podem estar ocupadas por outro programa.
- Convite expirado ou revogado: peça um convite novo ao mestre. Em uma conexão interrompida, use **Reconectar** se o convite ainda for válido.
- CORS ou redirecionamento no áudio: peça um link direto que permita leitura ou importe o arquivo autorizado.
- Tabletop bloqueado em iframe: em vez de incorporar o endereço, compartilhe a aba. Se ela parou de ser capturada, escolha a fonte novamente.
- Sem áudio: confirme os volumes locais e clique em **Ativar áudio** se o navegador bloqueou autoplay.
