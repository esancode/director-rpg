# Segurança

## Reporte privado

Envie o relato ao mantenedor por e-mail em [erickvicentedeveloper@gmail.com](mailto:erickvicentedeveloper@gmail.com), com o assunto `[Director RPG] Segurança`. Use **Security → Report a vulnerability** no GitHub quando essa opção estiver habilitada. Evite publicar detalhes da falha, convites, chaves ou dados de participantes em issues.

Envie a versão testada, o impacto observado, os papéis necessários, um caso mínimo em ambiente próprio e a mitigação conhecida. Indique se o problema envolve dados reais sem anexá-los. Aguarde a análise antes de divulgar detalhes publicamente.

## Escopo da beta

Mantenha atualizados o app e os serviços externos. Use `npm audit`, mantenha o banco e os buckets privados e configure HTTPS. O serviço administrativo permanece no servidor. Convites podem ser revogados. Um JWT do LiveKit emitido antes da revogação pode continuar aproveitável até expirar em algumas instalações self-hosted.

O projeto está preparando a primeira beta. A cobertura inicial é a versão 0.1.0.
