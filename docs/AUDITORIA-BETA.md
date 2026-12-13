# Auditoria da beta

## Arquitetura e problemas corrigidos

| Área | Antes | Preparação para a beta |
| --- | --- | --- |
| Contas | Acesso global por um link do mestre | Conta Supabase por pessoa, cookies HttpOnly, UUID de conta como proprietário. Acesso legado opcional configurado pelo operador. |
| Banco | Autorização no servidor por uma única chave e linha do estúdio | RLS para leitura do próprio registro. Escrita pelo backend autorizado com revisão. Serviço administrativo restrito a operações de servidor. |
| Convites | Válidos enquanto a sessão existia, sem cota para emissão | Expiração, revogação, associação com sessão e papel, rate limiting e limites de jogadores, espectadores e salas. |
| Uploads | URL assinada gravava direto no prefixo final. Dimensão e áudio eram validados no navegador | Objeto em área temporária, autorização de confirmação, MIME, tamanho, dimensões, assinatura de formato e SHA-256 de áudio. Cota por conta. |
| Navegador | Sem política de conteúdo global. Mídia de jogador ligada por padrão | Política de conteúdo, CSRF para mutações, confirmação explícita dos dispositivos, indicador de transmissão e liberação local na saída. |
| Dados e mídia | Consulta frequente do documento inteiro | Resposta reduzida com revisão igual, intervalo maior em abas ocultas e sinais do LiveKit. Resolução padrão reduzida, dynacast e stream adaptativo preservados. |
| Repositório | Sem licença, documentação de contribuição ou CI de release | MIT aprovada, instruções de instalação, política de segurança, scanner, CI sem deploy e templates. |

O projeto mantém os componentes de editor, palco, música e campanhas existentes. Nenhuma dependência de produção foi adicionada ou removida. O lockfile documenta os avisos de licença. O Node mínimo foi ajustado para 22.22 por causa de uma dependência transitiva do cliente LiveKit. O ESLint 9 permanece no ambiente de desenvolvimento, com atualização indicada no próximo ciclo.

## Arquivos

- **Criados, aplicação:** `app/api/auth/route.ts`, `app/entrar/page.tsx`, `app/estudio/page.tsx`, `app/guia/page.tsx`, `app/privacidade/page.tsx`, `components/account-form.tsx`, `lib/policy.ts`, `lib/invites.ts`, `lib/uploads.ts`, `lib/upload-format.ts`, `lib/i18n.ts` e `public/capturas/estudio.png`.
- **Criados, operação:** `supabase/migrations/202612120001_public_beta.sql`, `tests/security.test.ts`, `tests/rls.sql`, `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `scripts/check-release.mjs`, `.github/workflows/ci.yml`, os três templates em `.github/ISSUE_TEMPLATE` e `.github/pull_request_template.md`.
- **Criados, comunidade:** `LICENSE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `CHANGELOG.md` e os guias, notas, avisos e relatório em `docs/`.
- **Modificados:** `app/page.tsx`, `app/layout.tsx`, `app/styles.css`, `app/mestre/page.tsx`, rotas de `director`, `assets`, `music` e `music/youtube`; `lib/client.ts`, `lib/server.ts`, `lib/model.ts`, `lib/music-files.ts`, `lib/music-model.ts`; `components/director.tsx`, `components/audience.tsx`, `components/media.tsx`, `components/stage.tsx`; `next.config.ts`, `package.json`, `package-lock.json`, `.env.example`, `.gitignore` e `README.md`.
- **Retirados da distribuição prevista:** `public/art/ritual.webp` e `public/art/scenes.webp`. As cópias foram preservadas localmente em `.private-art/`.

## Resultados

- TypeScript, ESLint, 18 testes automatizados, build normal e build standalone passaram em instalação limpa. O registro npm não reportou vulnerabilidades conhecidas nas versões travadas.
- O pacote standalone iniciou com Node.js 22.24 em localhost. A página inicial incluiu a política de conteúdo (CSP), e o modo local, o guia, a página de privacidade e a captura responderam com HTTP 200.
- O mantenedor confirmou que o projeto nunca teve Git. O scanner passou no índice do primeiro repositório local, e as exclusões de `.env.local` e `.private-art/` foram verificadas.
- A migração foi reaplicada em PostgreSQL descartável via PGlite. Foram verificadas a leitura apenas pelo proprietário, a proibição de escrita direta, a quota de upload, o contador e o teto de sessões.
- No Chromium, duas contas de teste com um servidor simulado de Auth e Storage tiveram campanhas e arquivos separados. O teste confirmou cookies HttpOnly, bloqueio entre origens, confirmação de WAV por hash e rejeição de um arquivo disfarçado de áudio.
- Uma sala com LiveKit real em localhost validou convidados sem conta, limite de espectadores, ativação voluntária dos dispositivos, continuidade de câmera e música na troca de overlay, retirada da publicação do tabletop e encerramento. O teste usou dispositivos virtuais.
- O Compose compilou e iniciou a aplicação no Ubuntu via WSL. Em staging isolado, o PostgreSQL do Supabase aplicou o schema e a migração da beta e executou `tests/rls.sql`. Uma nova aplicação da migração preservou as contas, os objetos do Storage e o conteúdo dos estúdios de teste.
- Em duas contas de staging, GoTrue enviou a confirmação ao Mailpit por SMTP. O teste verificou login após a confirmação, renovação da sessão, cookies HttpOnly, isolamento entre contas e bloqueio de requisições de outra origem. O Storage recebeu PNG e WAV por upload assinado, rejeitou um WAV com hash divergente e impediu que a segunda conta concluísse ou lesse os arquivos da primeira.
- Com o LiveKit do Compose, a emissão de tokens respeitou aprovação de jogador, permissões de espectador e limite de vagas. O convite foi invalidado após encerrar a sessão.
- O endereço privado definido no SECURITY.md recebeu o e-mail de teste na caixa de entrada.
- Na instalação pública, o Brevo entregou a confirmação de cadastro. Foram verificados a ativação da conta, os redirecionamentos do Supabase após a configuração, o login, a renovação da sessão, o acesso à campanha legada e um upload assinado de WAV com leitura restrita. A sessão HTTPS com LiveKit Cloud exibiu as câmeras de mestre e jogador nos dois navegadores, incluindo espelhamento e revogação do convite ao encerrar. Foram usados dois contextos Chromium com dispositivos virtuais na mesma rede.
- Antes da migração, foi salvo e verificado um backup local criptografado da campanha legada, dos metadados do Storage e dos sete arquivos. O repositório público também tem recebimento privado de relatos de segurança pelo GitHub.

## Limitações de segurança e operação

- A validação de mídia confere cabeçalhos, tamanho, dimensões e hash do áudio, além da decodificação no navegador. Ela não é um verificador antivírus ou um decodificador completo de imagens no servidor.
- Limites de câmera são solicitados ao navegador. O teto absoluto de participantes por sala é aplicado pelo LiveKit. Em algumas configurações do LiveKit autogerido, um token já emitido pode ser usado até expirar.
- Uploads assinados ficam reservados até a expiração. A primeira próxima importação remove arquivos temporários vencidos do mesmo mestre. Operadores devem monitorar órfãos, disco e egress.
- Não existe proxy de mídia com URL arbitrária no backend. Links públicos são abertos no navegador. A segurança de conteúdo já recebido, de DNS e de autenticação de serviços de mapa depende desses serviços.
- A revisão do primeiro índice Git cobre os arquivos destinados à publicação. Backups, configurações e artefatos de deploy anteriores ficam fora dessa revisão.

## Pendências

### Melhorias importantes

- Testar com leitores de tela, celular físico e dispositivos em redes diferentes. Cobrir variações de Safari, TURN e latência elevada.
- Revisar a licença dos binários opcionais do Sharp/libvips antes de distribuir imagens e testar restauração de backups.
- Planejar transferência da área legada para uma conta após verificar titularidade. A migração atual preserva a área no proprietário existente.
- Adotar processo periódico de limpeza para contas inativas, revisar custos reais e qualificar as ofertas gratuitas no ambiente escolhido.

### Melhorias opcionais

- Inglês revisado para o estúdio completo. A interface publicada fica em português brasileiro.
- Documentar guias extras, modelos autorizados da comunidade e métricas locais de consumo.

Referências: [instalação e variáveis](HOSPEDAGEM.md), [licenças](LICENCAS.md), [roteiro](TESTES.md) e [checklist](BETA.md).
