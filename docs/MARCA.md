# Identidade visual do Director RPG

A marca combina um olho angular com um dado de vinte faces. O vermelho é `#E73847`. Na composição principal, o símbolo fica à esquerda e o nome aparece em branco sobre fundo escuro. O slogan é **Você conta a história. O Director cuida da experiência.**

| Arquivo | Uso |
| --- | --- |
| [Logo principal](../public/brand/logo.svg) | Símbolo vermelho e nome branco, com fundo transparente |
| [Logo branca](../public/brand/logo-branca.svg) e [logo vermelha](../public/brand/logo-vermelha.svg) | Composições em uma só cor |
| [Símbolo vermelho](../public/brand/simbolo.svg), [branco](../public/brand/simbolo-branco.svg) e [monocromático](../public/brand/simbolo-monocromatico.svg) | Versões isoladas. A versão monocromática aceita `currentColor` quando usada como SVG inline |
| [Símbolo compacto](../public/brand/simbolo-compacto.svg) e [favicon](../app/favicon.ico) | Versão simplificada no favicon de 16 px. O arquivo ICO também inclui versões de 32 e 48 px |
| [Ícone para tela inicial](../app/apple-icon.png) | PNG de 180 × 180 px |
| [PNG 512 × 512](../public/brand/simbolo-512.png) e [PNG 1024 × 1024](../public/brand/simbolo-1024.png) | Símbolo com fundo transparente para divulgação |
| [Open Graph](../public/brand/open-graph.png) | Arte de 1200 × 630 px para compartilhamento |

O componente [Brand](../components/brand.tsx) reúne a marca e o nome nas telas do produto. A interface usa o SVG isolado como máscara, o que preserva os espaços negativos ao aplicar a cor do tema.
