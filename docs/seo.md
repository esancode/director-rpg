# SEO e descoberta do Director RPG

O Director RPG é um estúdio gratuito, de código aberto e sem anúncios para dirigir sessões de RPG de mesa no navegador. Ele reúne overlays, câmeras, cenas, mapas e trilhas. O mestre precisa de conta para abrir uma sessão online. Jogadores e espectadores acessam por convite.

## Diagnóstico e arquitetura

A versão anterior entregava HTML via Next.js e já tinha favicon, imagem de compartilhamento e guia do mestre. A landing e os documentos alternavam idioma na mesma URL por cookie. Os metadados eram gerais e faltavam sitemap, canônicas e regras de indexação da área interativa.

- `lib/site.ts` resolve a origem pública, o repositório e as versões localizadas. `lib/seo.ts` concentra canônicas, títulos, descrições e metadados sociais. Os arquivos `app/favicon.ico`, `app/apple-icon.png` e `public/brand/open-graph.png` são os assets oficiais.
- As páginas públicas são renderizadas no servidor. Os endereços bilíngues têm idioma fixo, links recíprocos em `hreflang` e `x-default` apontando para o inglês. O seletor mantém a preferência no estúdio. [URLs localizadas no Google](https://developers.google.com/search/docs/specialty/international/localized-versions)
- `app/sitemap.ts` e `app/robots.ts` leem a configuração canônica. Em produção, o sitemap lista somente páginas públicas. `/llms.txt` repete os principais links em Markdown e serve como recurso complementar. A busca com IA do Google segue os fundamentos de busca e não exige esse arquivo. [Guia de otimização para IA do Google](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide)
- A landing inclui `WebSite` e `WebApplication`, subtipo de `SoftwareApplication`. Os tutoriais usam `Article` e `BreadcrumbList`. O preço zero consta no conteúdo e no schema. A exibição destacada de aplicativo do Google tem requisitos adicionais, incluindo avaliação ou nota agregada. A FAQ usa HTML nativo e o Google encerrou a exibição de resultados enriquecidos de FAQ. [Schema.org WebApplication](https://schema.org/WebApplication) · [Requisitos de software do Google](https://developers.google.com/search/docs/appearance/structured-data/software-app) · [Atualizações da busca do Google](https://developers.google.com/search/updates)

## Rotas indexáveis

| Rotas | Conteúdo |
| --- | --- |
| `/` e `/pt-br` | Apresentação, benefícios e perguntas frequentes |
| `/guide` e `/guia` | Primeiros passos, instalação e código-fonte |
| `/privacy` e `/privacidade` | Privacidade, arquivos e mídia |
| `/guias` e sete artigos em `/guias/*` | Preparação da mesa, overlay e câmeras, transmissão, música e efeitos, cenas, convites e hospedagem |

A pesquisa qualitativa mostrou consultas sobre transparência de PNG para câmeras, captura para OBS e música em chamadas de RPG. Os primeiros guias respondem a essas tarefas e consolidam câmeras com overlays e efeitos com direção sonora. O texto distingue o mixer de uma mesa dedicada de efeitos e explica a captura no OBS como configuração externa. [Exemplo de overlay PNG](https://blog.jamboeditora.com.br/overlays-para-streaming-de-rpg-tormenta20-e-imperio-de-jade/) · [Discussão sobre ferramentas e trilha para RPG](https://www.reddit.com/r/rpg_brasil/comments/1iqa8dk)

## Indexação e acesso

`/estudio`, `/entrar`, `/entrada/*`, `/mestre`, `/demo` e `/api/*` enviam `X-Robots-Tag: noindex, nofollow`. Sessões, tokens, campanhas, convites e arquivos privados continuam sujeitos à autorização da aplicação e ficam fora do sitemap, metadados públicos e `llms.txt`. O link da demo em conteúdo público leva a um estúdio local isolado do conteúdo de outras pessoas.

O `robots.txt` permite que rastreadores leiam o `noindex` das rotas privadas e dos previews acessíveis. Em preview e hosts alternativos, o site envia `X-Robots-Tag: noindex, nofollow` em todas as respostas de página e omite o sitemap do `robots.txt`. Em desenvolvimento, o `robots.txt` também bloqueia rastreamento. Controle de acesso, como Vercel Deployment Protection, é a camada apropriada para previews privados. [Diretiva noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing) · [Cabeçalhos na Vercel](https://vercel.com/docs/headers/response-headers)

| Plataforma | Rastreamento de pesquisa | Fetch sob demanda | Controle separado de treinamento |
| --- | --- | --- | --- |
| Google / Gemini | `Googlebot` para Google Search e seus recursos de IA | Consulte a lista de fetchers do Google por produto | `Google-Extended` é um token de controle de treinamento Gemini e de alguns usos de grounding, separado de Search |
| Bing | `bingbot` | Consulte as ferramentas do Bing | Nenhuma regra especial configurada para Bing |
| OpenAI | `OAI-SearchBot` | `ChatGPT-User` | `GPTBot` |
| Anthropic | `Claude-SearchBot` | `Claude-User` | `ClaudeBot` |
| Perplexity | `PerplexityBot` | `Perplexity-User`, que geralmente ignora robots.txt | O PerplexityBot é descrito como rastreador de busca, sem uso para treinamento de modelos fundacionais |

A regra geral permite descoberta na origem de produção. A aplicação não define restrições específicas de treinamento nem usa o user-agent para variar o conteúdo. [Google crawlers](https://developers.google.com/crawling/docs/crawlers-fetchers/google-common-crawlers) · [Bing Webmaster Guidelines](https://www.bing.com/webmasters/help/bing-webmaster-guidelines-30fba23a) · [OpenAI bots](https://developers.openai.com/api/docs/bots) · [Anthropic crawlers](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) · [Perplexity crawlers](https://docs.perplexity.ai/docs/resources/perplexity-crawlers)

## Configuração

| Variável | Valor |
| --- | --- |
| `DIRECTOR_PUBLIC_URL` | Origem final em HTTPS. O padrão público é `https://director-rpg.vercel.app`. Esta variável já determina a origem esperada pelo acesso online. Em produção, use o host exato, inclusive a escolha entre domínio raiz e `www`. |
| `DIRECTOR_REPOSITORY_URL` | Opcional, para instalações cujo código oficial está em outro repositório. |
| `DIRECTOR_GOOGLE_VERIFICATION` | Opcional, conteúdo da meta tag `google-site-verification`. |
| `DIRECTOR_BING_VERIFICATION` | Opcional, conteúdo da meta tag `msvalidate.01`. |

Na Vercel, use o ambiente Production para a URL e para as verificações da instalação pública. Mantenha o proxy repassando o host público em instalações próprias. O HTML continua disponível localmente, mas as rotas de indexação ficam desativadas fora da origem de produção.

## Como publicar um guia

1. Acrescente uma entrada em `lib/guides.ts` com slug estável, título, descrição, resposta direta, seções, exemplo prático, guias relacionados e chamada à ação. O diretório, a página, o sitemap e `llms.txt` usam essa lista.
2. Confirme as instruções no estúdio. Para imagens, use uma captura real, redimensionada e em WebP, com dimensões e descrição alternativa. Guarde a imagem em `public/capturas/guias/`.
3. Revise a URL e seus links, conferindo o artigo em um navegador móvel e sem JavaScript. Preserve endereços publicados. Se um slug mudar, configure um redirecionamento permanente para o novo conteúdo.

## Search Console e Bing

1. No [Google Search Console](https://search.google.com/search-console), adicione a propriedade **Prefixo do URL** para o host da Vercel. Selecione a opção de tag HTML, copie o atributo `content` para `DIRECTOR_GOOGLE_VERIFICATION` e verifique após publicar. Para domínio próprio, a propriedade de domínio pode ser verificada por DNS. [Verificação de propriedade](https://support.google.com/webmasters/answer/9008080)
2. Abra **Sitemaps**, envie `sitemap.xml` e confira processamento e URLs descobertas. Use **Inspeção de URL** nas duas landings e em um guia novo. Solicite indexação nas páginas prioritárias depois de verificar o teste ao vivo. [Sitemaps](https://support.google.com/webmasters/answer/7451001) · [Inspeção de URL](https://support.google.com/webmasters/answer/9012289)
3. No [Bing Webmaster Tools](https://www.bing.com/webmasters/), importe a propriedade validada do Search Console ou adicione o site e use a tag HTML. Para esta última opção, copie o atributo `content` para `DIRECTOR_BING_VERIFICATION`. Depois de verificar, envie o sitemap em **Sitemaps** e use **URL Inspection** ou **URL Submission** quando precisar conferir ou sugerir páginas. [Inspeção no Bing](https://www.bing.com/webmasters/help/url-inspection-55a30305) · [Envio de URLs no Bing](https://www.bing.com/webmasters/help/url-submission-62f2860b)

## Migração para domínio próprio

1. Adicione a origem nova ao projeto na Vercel e confirme DNS e HTTPS. Defina `DIRECTOR_PUBLIC_URL` na produção e publique. Atualize o Site URL e a lista de URLs de redirecionamento do Supabase Auth, incluindo `https://novo-host/entrar`. Confira as listas de origens da infraestrutura quando a instalação as tiver.
2. Faça o domínio da Vercel e demais aliases redirecionarem permanentemente para o novo domínio, com 308 ou 301. Configure a origem antiga em **Domains → Redirect to**, preservando caminho e query string. Teste essa preservação com `/guia?origem=migracao` e uma URL de entrada fictícia antes de depender dos redirects. Se a função de domínio não preservar ambos, use uma regra permanente por host no proxy de borda. Feche sessões ativas antes da troca. Confira convites e login nos dois endereços. [Redirecionamentos na Vercel](https://vercel.com/docs/domains/working-with-domains/deploying-and-redirecting)
3. Verifique o domínio novo nos buscadores e envie o novo sitemap. Use **Mudança de endereço** no Search Console quando disponível para as propriedades verificadas. Atualize links absolutos do README, textos de divulgação e perfis externos. Mantenha os redirecionamentos do domínio antigo. [Migração de domínio no Google](https://developers.google.com/search/docs/crawling-indexing/site-move-with-url-changes)

## Acompanhamento e lançamento

- No Search Console e no Bing, acompanhe impressões, cliques, consultas e páginas indexadas. Compare as duas landings e os guias separadamente. Inspecione exclusões inesperadas e as canônicas identificadas pelo rastreador.
- Vercel Web Analytics e Speed Insights são opcionais. Se aprovar a coleta, verifique as condições do plano no painel, habilite o recurso escolhido e siga o guia para App Router. Restrinja o componente ao conteúdo público e confirme que caminhos de convite e identificadores ficam fora da coleta. Nenhum pacote de monitoramento é necessário para usar o site. [Web Analytics](https://vercel.com/docs/analytics/quickstart) · [Speed Insights](https://vercel.com/docs/speed-insights/quickstart)
- A landing usa captura WebP responsiva prioritária, dimensões explícitas e PNG de fallback. As capturas dos guias carregam sob demanda. Imagens de marca e capturas podem ficar em cache por um dia. A tipografia usa fontes do sistema. Os componentes de áudio, LiveKit e edição são carregados no estúdio, separados das rotas públicas. Use Lighthouse para o laboratório e Core Web Vitals do Search Console quando houver amostras reais de LCP, CLS e INP. [Relatório de Core Web Vitals](https://support.google.com/webmasters/answer/9205520)
- Sugestões de tópicos para o GitHub incluem `tabletop-rpg`, `ttrpg`, `game-master`, `rpg-tools`, `overlay`, `audio-mixer`, `live-streaming`, `self-hosted` e `open-source`.

### Medição local de referência

Build de produção servido por HTTPS local e auditado com Lighthouse 13.8.0. As quatro páginas alcançaram 100 em SEO, acessibilidade e boas práticas. A captura principal passou de cerca de 438 KB em PNG para 26 KB em WebP móvel e 80 KB em WebP de desktop.

| Página | Perfil | Performance | LCP | CLS |
| --- | --- | ---: | ---: | ---: |
| `/` | Móvel | 95 | 1,59 s | 0 |
| `/pt-br` | Móvel | 93 | 1,54 s | 0 |
| `/pt-br` | Desktop | 100 | 0,49 s | 0 |
| Guia de overlays | Móvel | 91 | 1,89 s | 0 |

Os resultados são de laboratório e variam com o ambiente. O INP de usuários reais e o desempenho na Vercel ficam para medição após a publicação.

### Checklist

- [ ] Rodar `npm run build`, `npm run lint`, `npm run typecheck` e `npm test`.
- [ ] Conferir HTML inicial, idiomas, canônicas, imagem social, dados estruturados e respostas 404.
- [ ] Conferir sitemap, robots e `noindex` na origem de produção, em preview e em rotas privadas.
- [ ] Repetir o fluxo de entrada com um convite de jogador e de espectador de teste.
- [ ] Confirmar visual móvel, links da documentação e Lighthouse na origem publicada.
- [ ] Verificar propriedade, enviar o sitemap e inspecionar as landings após a publicação autorizada.
