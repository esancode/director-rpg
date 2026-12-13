<p align="center"><img src="public/brand/simbolo.svg" alt="" width="128" height="88"></p>

<h1 align="center">Director RPG</h1>

<p align="center"><strong>Você conta a história. O Director cuida da experiência.</strong></p>

O Director RPG é uma ferramenta gratuita, sem anúncios e de código aberto para mestres de RPG de mesa. Reúne câmeras, microfones, overlays, músicas e mapas em um estúdio de direção audiovisual.

A interface abre em inglês por padrão. Escolha **Português** no seletor de idioma da página inicial ou nas configurações do estúdio.

[English README](README.en.md) · [Abrir o site em português](https://director-rpg.vercel.app/pt-br) · [Experimentar sem conta](https://director-rpg.vercel.app/demo) · [Guias públicos](https://director-rpg.vercel.app/guias)

![Estúdio local do Director RPG com a nova marca e a campanha modelo O Outro Lado](public/capturas/estudio-director-rpg.png)

## O que você pode fazer

- Criar e duplicar campanhas independentes. A primeira contém três composições editáveis de demonstração.
- Posicionar câmeras sobre fundos ou sob molduras transparentes. Convites de jogador e espectador funcionam sem conta.
- Alternar overlays ao vivo com Dissolve, Fade ou Corte. Cenas podem incluir uma trilha sonora.
- Importar MP3, WAV e OGG, controlar volumes, repetir e aplicar crossfade. Links de áudio precisam apontar diretamente para mídia pública que permita CORS. Para tocar uma faixa referenciada no YouTube na sessão, vincule um arquivo de áudio autorizado.
- Compartilhar um tabletop, ocultá-lo da transmissão para preparar o mapa e usar capas diferentes por overlay.

## Execução local

Requer Node.js 22.22 ou superior e npm. Na raiz do repositório:

```sh
npm ci
npm run dev
```

Abra [a página local](http://localhost:3000) ou [o estúdio em modo de demonstração](http://localhost:3000/demo). A demonstração armazena a edição no navegador e não exige serviços externos. A transmissão para outros dispositivos requer o ambiente online.

Para habilitar contas, armazenamento compartilhado e LiveKit, copie `.env.example` para `.env.local`. Crie seus próprios serviços ou hospede-os conforme o [guia de instalação](docs/HOSPEDAGEM.md). Aplique o [schema base](supabase/schema.sql) e a [migração da beta](supabase/migrations/202612120001_public_beta.sql). Guarde as credenciais fora do Git. Use HTTPS fora de localhost.

Para executar a versão de produção localmente:

```sh
npm run build
npm run start
```

## Arquitetura

- **Next.js e React** para página pública, estúdio e telas de entrada. **Zustand** centraliza o estado do estúdio e do transporte musical no navegador.
- **Supabase Auth, Postgres e Storage** para contas, RLS de leitura, documentos de campanha, cotas e arquivos privados. As rotas autorizam e validam mutações. O modo local usa IndexedDB para arquivos.
- **LiveKit** leva áudio, vídeo e sinais de mudanças de palco. **Web Audio API** mistura as faixas do mestre em uma publicação independente dos microfones.
- **TypeScript, ESLint, Node Test Runner** e o [teste de RLS](tests/rls.sql) validam modelos, segurança e limites. O [roteiro de testes](docs/TESTES.md) descreve a validação audiovisual.

## Uso e operação

- [Guia do mestre](docs/USO.md)
- [Instalação, variáveis e hospedagem própria](docs/HOSPEDAGEM.md)
- [Privacidade e dados](docs/PRIVACIDADE.md)
- [Roadmap](docs/ROADMAP.md) e [changelog](CHANGELOG.md)
- [Identidade visual e arquivos para divulgação](docs/MARCA.md)
- [SEO, indexação e migração de domínio](docs/seo.md)
- [Notas e checklist da beta](docs/BETA.md) e [relatório de auditoria](docs/AUDITORIA-BETA.md)

Haverá diferenças de codecs, autoplay e captura entre navegadores. Endereços de iframes já mostrados continuam sujeitos ao serviço externo. O navegador do mestre precisa transmitir a música e permanecer aberto para manter a captura de tela. A troca de campanhas com sessão ativa pede confirmação. Franquias, banda, armazenamento, e-mail e hospedagem podem gerar custos do operador.

## Comunidade e licença

O código original é distribuído sob [MIT](LICENSE), de Erick Vicente Barreto. Consulte os [créditos e licenças de terceiros](docs/LICENCAS.md). O projeto é independente de propriedades intelectuais de RPG de terceiros.

Leia [como contribuir](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md). Use os templates de issues para bugs, sugestões e documentação. Relate vulnerabilidades pelo [canal privado](SECURITY.md).
