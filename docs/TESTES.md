# Roteiro de testes

Execute `npm ci`, `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`. Use bancos e salas de teste. Nunca configure credenciais de produção na CI.

## Contas, dados e limites

1. Crie dois mestres com contas de teste e abra cada um em um perfil separado. Confirme que cada um recebe três modelos editáveis. Edite o nome de um modelo e recarregue os dois perfis. A edição deve aparecer apenas para o titular.
2. Crie uma campanha vazia, importe uma imagem e uma faixa. Copie IDs ou nomes de objetos do primeiro mestre para o segundo. O segundo deve receber indisponibilidade ou seu próprio objeto se já tiver conteúdo idêntico. Confirme também que o segundo não pode alterar o estado do primeiro.
3. Em um banco descartável, aplique o schema e as migrações em ordem e rode `tests/rls.sql` com `psql -v ON_ERROR_STOP=1`. O roteiro usa transação e rollback. Verifique também a expiração, revogação, rate limiting e a quota com limites baixos em staging.
4. Envie um WAV e um PNG válidos e arquivos com extensão trocada. A API deve confirmar apenas os objetos válidos. Teste uma resposta de orçamento esgotado e o reaproveitamento do mesmo áudio por hash.

## Mestre, jogador e espectador

1. Inicie uma sessão, abra um convite de jogador em outro perfil, solicite entrada e aprove. Abra um espectador em um terceiro perfil. O jogador deve começar sem transmitir se não marcou as opções; o espectador deve ter apenas recepção.
2. Teste câmera, microfone, espelhamento, troca de dispositivo, recusa de permissão e saída da sala. Teste a entrada também em um celular real.
3. Troque de overlay durante uma conversa e com música tocando. Verifique que as conexões, as vozes e a trilha musical continuam. Alterne Dissolve, Fade e Corte. Teste várias trocas consecutivas e reconexão.
4. Compartilhe uma aba sem informações privadas. Oculte a captura e confirme no painel da sala LiveKit que a trilha de tela saiu, enquanto a aba continua sendo capturada no mestre. Exiba novamente. Use capas diferentes e faça novo teste ao sair do compartilhamento nativo.
5. Importe duas faixas autorizadas. Teste crossfade, pausa suave e volume local. Encerre a sessão. A sala e as trilhas devem ser liberadas, e os links antigos devem expirar. Confira o palco e os controles com movimento reduzido e teclado.
