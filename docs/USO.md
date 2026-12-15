# Guia do mestre

## Cinematics

1. Abra **Cinematics → Criar cinematic**. Importe um MP4 ou WebM de até 50 MB e até 60 minutos. O próprio navegador decodifica o vídeo e gera a miniatura. Vídeos mudos funcionam e você pode trocar a miniatura.
2. Em **Configurações**, ajuste o volume do vídeo, vincule uma faixa da campanha e escolha os fades. Em **Ao finalizar**, escolha retornar à mesa, congelar o último frame ou entrar em uma cena com a transição configurada nela.
3. Em **Narração**, cole o texto e clique em **Distribuir trechos**. A sugestão usa a pontuação e o número de palavras. Ajuste as marcações na timeline ou escolha **Sincronizar narrando**. Depois da contagem regressiva, pressione **Espaço** para marcar cada trecho. **Backspace** desfaz a marcação, **Enter** controla o vídeo e **Esc** sai do ensaio. Para refazer apenas um intervalo, selecione o primeiro trecho e indique até onde deseja marcar.
4. Adicione pausas dramáticas pela posição atual do vídeo. Durante a reprodução, a pausa congela o quadro e mantém a voz disponível. Escolha se a trilha vinculada continua ou pausa. Use **Espaço** para retomar.
5. Use **Ensaiar** para praticar sem interferir na sessão. **Vista do jogador** esconde o teleprompter na prévia local. Em sessão, clique em **Pré-carregar**, confira quantos dispositivos estão prontos e use **Reproduzir para a mesa**. Se alguém ainda estiver carregando, o estúdio pede confirmação para iniciar.

O mestre pode usar as setas para avançar e voltar cinco segundos, **N** para alternar o teleprompter, **M** para a trilha, **F** para tela cheia e **Esc** para sair da tela cheia ou encerrar. Se o navegador bloquear som ou tela cheia, o convidado pode ativá-los na apresentação.

O roteiro, as instruções e as pausas futuras ficam na campanha privada. Os convidados autorizados recebem a mídia da reprodução atual e o estado do player. A publicação de captura de tabletop é suspensa durante a apresentação ao vivo. Para editar ou ensaiar com uma captura ativa, compartilhe uma aba externa do mapa.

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
