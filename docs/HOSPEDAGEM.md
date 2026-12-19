# Instalação e hospedagem

O estúdio local roda com `npm run dev` e não exige conta nem infraestrutura externa. O acesso compartilhado usa **Supabase** para contas, banco e arquivos e **LiveKit** para mídia. Use Node.js 22.22 ou superior, npm e HTTPS fora do localhost.

O [guia de SEO e indexação](seo.md) cobre o domínio canônico, a migração de URLs e a verificação do site nas ferramentas de pesquisa.

## Cinematics

Aplique [202612140001_cinematics.sql](../supabase/migrations/202612140001_cinematics.sql) após a migração da beta, antes de publicar uma atualização com Cinematics. A migração cria o bucket privado `director-video` e inclui vídeos na cota compartilhada de arquivos. A funcionalidade local usa IndexedDB e funciona sem essa migração.

Em seguida, aplique [202612190001_upload_quota.sql](../supabase/migrations/202612190001_upload_quota.sql) para calcular a cota pelos tamanhos dos arquivos e das reservas pendentes.

O limite por vídeo é de 50 MB. Ajuste o limite global do Supabase Storage para permitir o tamanho escolhido. O navegador precisa conseguir decodificar a combinação de contêiner e codec. Prefira MP4 com H.264 ou WebM com VP8/VP9 e teste os dispositivos da mesa antes de usar. O aplicativo preserva o arquivo original e o Storage envia os bytes aos convidados por URLs assinadas. O consumo de tráfego cresce com o número de pessoas assistindo. Excluir uma cinematic remove sua configuração da campanha. Os arquivos permanecem disponíveis para outras cinematics que usem a mesma mídia.

Os comandos ao vivo usam o estado revisado da sessão. O LiveKit envia avisos de atualização e de prontidão. O player combina timestamp do servidor, relógio estimado e correção local de desvio. Vozes continuam no LiveKit e a trilha de fundo da mesa usa o mixer existente. Vídeo e trilha vinculada são sincronizados no browser de cada convidado. As URLs assinadas expiram após 15 minutos e o aplicativo só emite novas URLs para a mídia preparada ou ativa com um convite válido.

## Serviços gerenciados

1. Crie o seu projeto no Supabase. No SQL Editor, aplique primeiro [schema.sql](../supabase/schema.sql) em um projeto vazio e depois [public_beta.sql](../supabase/migrations/202612120001_public_beta.sql). Em instalações existentes, faça backup e aplique apenas a migração nova. Ela não move campanhas nem objetos entre contas.
2. Em Authentication, habilite login por e-mail e senha, escolha a URL pública do estúdio e permita `https://seu-host/entrar` como URL de redirecionamento. Ative confirmação de e-mail por padrão e configure SMTP próprio antes de abrir cadastros. Sem cadastro público, o operador pode criar usuários confirmados pelo painel do Supabase. O formulário nunca publica as chaves do projeto.
3. Crie um projeto LiveKit Cloud. Copie a URL segura WebSocket, a chave e o segredo. O servidor usa essas credenciais para emitir tokens de curta duração e criar salas com os limites configurados.
4. Importe seu repositório para a Vercel, configure o ambiente com as variáveis abaixo e build padrão `npm run build`. Use um domínio HTTPS próprio ou o domínio estável fornecido pelo provedor. Defina `DIRECTOR_PUBLIC_URL` com a origem exata. Previews com outra origem precisam de configuração independente se forem usados para testar operações de escrita.
5. Use uma conta de teste antes de abrir inscrições. Execute o [roteiro de validação](TESTES.md). Monitore armazenamento, saída de dados, minutos de mídia, operações de banco e envio de e-mail. Franquias e preços dependem do provedor.

## Self-hosted

O Compose deste repositório executa a aplicação e, no perfil `rtc`, o LiveKit. Instale o [Supabase oficial com Docker Compose](https://supabase.com/docs/guides/self-hosting/docker) separadamente para manter autenticação, Storage e Postgres conforme o upstream. Não exponha Studio, Postgres, serviço de imagens, chaves administrativas ou portas internas ao público.

1. Configure DNS, TLS e backup dos volumes do Supabase. O endereço público da API do Supabase é usado tanto pelo servidor quanto pelas URLs assinadas de upload. Configure CORS no proxy conforme o guia do Storage. A origem do Director precisa alcançar esse endereço diretamente. Ative SMTP próprio ou crie as contas pelo operador.
2. Aplique o schema e as migrações no banco Supabase. Em ambiente de laboratório ou operação, execute `psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/schema.sql` e depois o mesmo comando para cada arquivo em `supabase/migrations/`, em ordem de nome. Guarde o URL do Postgres fora do shell histórico e do repositório.
3. Copie `.env.example` para `.env` na raiz, substitua os valores conforme abaixo e execute `docker compose up -d --build director`. A porta 3000 fica no loopback. Configure um proxy reverso HTTPS apontando para `127.0.0.1:3000`. O Dockerfile usa a saída standalone e roda sem root.
4. Para o LiveKit no mesmo host Linux, crie `.local-livekit.yml` com as opções abaixo e rode `docker compose --profile rtc up -d`. Use um domínio RTC separado que encaminhe WebSocket HTTPS para `127.0.0.1:7880`. Defina `LIVEKIT_URL=wss://rtc.seu-host`. Em outras topologias, configure o LiveKit seguindo o [guia oficial de implantação](https://docs.livekit.io/transport/self-hosting/deployment/) e informe a sua URL à aplicação.

```yaml
port: 7880
bind_addresses: ["127.0.0.1"]
rtc:
  use_external_ip: true
  tcp_port: 7881
  udp_port: 7882
keys:
  CHAVE_GERADA_PELO_OPERADOR: SEGREDO_GERADO_PELO_OPERADOR
```

Libere as portas de mídia TCP e UDP conforme a configuração. O endereço de sinalização 7880 fica atrás do proxy. Para redes restritas, configure TURN e o domínio TLS dedicado conforme o [guia de portas do LiveKit](https://docs.livekit.io/transport/self-hosting/ports-firewall/). Teste com dois dispositivos em redes diferentes, incluindo uma conexão móvel. O Compose foi preparado para Linux. A execução completa do Compose precisa ser validada no host de destino.

## Variáveis

| Variável | Uso |
| --- | --- |
| `SUPABASE_URL` | Origem da API do projeto com HTTPS em produção |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave de serviço apenas no servidor |
| `SUPABASE_PUBLISHABLE_KEY` | Chave publicável ou a chave anon da instalação para autenticação e leituras sob RLS |
| `LIVEKIT_URL`, `LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET` | WebSocket para clientes e credenciais de emissão no servidor |
| `DIRECTOR_PUBLIC_URL` | Origem pública exata para cookies, confirmação e CSRF |
| `DIRECTOR_ALLOW_SIGNUP` | Habilita o formulário de cadastro quando igual a `true`. Também configure a política de cadastro no Supabase |
| `DIRECTOR_MAX_PLAYERS`, `DIRECTOR_MAX_SPECTATORS`, `DIRECTOR_MAX_SESSIONS` | Padrões 10, 12 e 20. Uma sessão ativa por mestre |
| `DIRECTOR_INVITE_HOURS`, `DIRECTOR_SESSION_HOURS` | Padrões 12 e 12. A sessão limita a emissão de novos tokens |
| `DIRECTOR_MAX_IMAGE_MB`, `DIRECTOR_MAX_MUSIC_MB`, `DIRECTOR_STORAGE_MB` | Padrões 20, 30 e 512. Máximos por formato definidos também nos buckets |
| `DIRECTOR_CAMERA_HEIGHT` | Resolução solicitada pelo cliente, 720 linhas por padrão e 24 fps. Não constitui limite imposto ao encoder de um cliente modificado |
| `DIRECTOR_TRUSTED_IP_HEADER` | Só use com proxy que sobrescreve o cabeçalho. Na Vercel é usado o cabeçalho do provedor. Sem IP confiável há um limite coletivo adicional |
| `DIRECTOR_REPOSITORY_URL`, `YOUTUBE_DATA_API_KEY` | Link opcional do código público e duração de vídeos via API oficial |
| `DIRECTOR_MASTER_KEY`, `DIRECTOR_STUDIO_ID` | Compatibilidade com instalação anterior. Omita em novas instalações públicas |

### Dados legados

A campanha de uma instalação pessoal continua acessível pelo link privado, se o operador mantiver a chave e o ID anteriores. Uma conta nova recebe uma área independente. Migrar uma área legada para uma conta envolve verificar a identidade do titular, mover objetos do prefixo antigo para o UUID da conta e atualizar o proprietário do registro. Isso exige backup e uma janela de manutenção. A migração desta beta não realiza essa transferência automaticamente.

### Consumo

As salas vazias expiram no LiveKit. Sessões antigas deixam de emitir tokens ou servir o palco, e deixam de contar no limite de novas sessões. O dono pode encerrá-las no painel. Uma URL de upload assinada reserva espaço até expirar. A rotina de novos uploads limpa envios temporários expirados do mesmo mestre. Se uma conta nunca voltar a enviar arquivos, o operador deve limpar objetos órfãos periodicamente com a API de Storage. O LiveKit usa assinatura adaptativa e dynacast. Os custos variam com resolução, duração, espectadores, egress do Storage, e-mail, backup e operação do servidor.
