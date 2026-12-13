# Director RPG v0.1.0 — Public Beta

O Director RPG ajuda mestres a dirigir câmeras, voz, mapas, overlays e trilhas sonoras durante sessões online. É gratuito, sem anúncios e de código aberto sob MIT. A instalação escolhe seu próprio Supabase e LiveKit.

- [Instalação gerenciada e própria](HOSPEDAGEM.md)
- [Guia do mestre](USO.md)
- [O que está disponível](../CHANGELOG.md)
- [Limites e testes](TESTES.md)
- [Contribuição e feedback](../CONTRIBUTING.md)
- [Contato privado para segurança](../SECURITY.md)

Durante a beta, podem ocorrer diferenças de captura, autoplay, codecs e reconexão entre navegadores. Players externos têm seus próprios termos, permissões e limites. Mesa, arquivos e transmissões dependem da infraestrutura do operador.

## Checklist de abertura

- [x] Código original licenciado sob MIT com titular confirmado.
- [x] Página pública e captura real do modo local.
- [x] Exemplos de ambiente, migração e documentação de uso, operação e privacidade.
- [x] Arte anterior sem prova de redistribuição retirada da área pública.
- [x] Isolamento de dados e cotas exercitados em PostgreSQL descartável.
- [x] Dependências auditadas no registro npm.
- [x] Snapshot publicável revisado pelo scanner e pacote standalone iniciado em localhost.
- [x] Confirmar com o mantenedor que o projeto nunca teve Git e revisar os arquivos do primeiro repositório local.
- [x] Rodar o Compose no Ubuntu com Supabase Auth, PostgREST e Storage, receptor SMTP Mailpit e LiveKit em staging isolado.
- [x] Configurar o contato privado no SECURITY.md e confirmar recebimento na caixa de entrada.
- [ ] Validar a entrega de confirmações com o SMTP da instalação online e testar a sessão por HTTPS em dois dispositivos, de redes diferentes, incluindo TURN quando aplicável.
- [ ] Fazer backup da instalação online, aplicar a migração da beta e verificar a atualização.
- [ ] Obter autorização explícita para publicar. Só então criar o repositório público ou mudar sua visibilidade, configurar a URL e fazer deploy ou release.
