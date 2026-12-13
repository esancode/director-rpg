# Contribuir com o Director RPG

Use Node.js 22.22 ou superior e `npm ci`. O modo `npm run dev` serve o estúdio local em `/demo`. Para testar convites, contas e mídia, configure um Supabase e um LiveKit de teste conforme o [guia de hospedagem](docs/HOSPEDAGEM.md).

1. Crie uma branch a partir de `main`, com um nome como `feature/capas`, `fix/convite-expirado`, `docs/turn` ou `chore/dependencias`.
2. Preserve a separação entre o motor de áudio, o palco, a comunicação LiveKit e as rotas autenticadas. Mantenha a interface principal em português brasileiro. Escreva testes para mudanças de autorização e persistência.
3. Rode `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`. Para mudanças audiovisuais, use o [roteiro](docs/TESTES.md).
4. Depois que o repositório for público, abra uma issue com o template adequado e use o template de pull request para propor a alteração. Inclua passos de reprodução, o comportamento esperado e a evidência do teste. Não cole convites reais, arquivos privados, nomes de participantes ou chaves.

São bem-vindas correções, testes, documentação, traduções completas, melhorias de desempenho e overlays originais ou com autorização de redistribuição comprovada. Informe a origem e a licença de novos recursos. Para vulnerabilidades, use o canal de [segurança](SECURITY.md).
