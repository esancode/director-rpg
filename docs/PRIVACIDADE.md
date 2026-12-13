# Privacidade para operadores

O Supabase Auth mantém e-mail, credenciais protegidas pelo provedor e os registros de autenticação. O aplicativo associa o UUID da conta ao estúdio. Cookies HttpOnly mantêm os tokens de conta e as provas de convite fora do JavaScript comum. As provas para jogadores são guardadas como hash no estúdio, junto ao nome de exibição e à situação da entrada.

Campanhas, arquivos importados, preferências e convites ativos são persistidos. O LiveKit transmite mídia aos papéis autorizados. O aplicativo não solicita gravação nem armazena automaticamente áudio ou vídeo das chamadas. O navegador pode guardar localmente escolhas de dispositivos, dados da demonstração e blobs importados no modo local. Sair da sala libera as trilhas locais.

Ocultar a tela remove sua publicação. A captura permanece local, e é publicada novamente quando o mestre exibe. Um iframe já entregue pode continuar acessível no serviço de origem. Links de mídia, mapas incorporados e a prévia oficial do YouTube podem conectar o navegador aos serviços externos.

O operador define retenção de logs, backups, remoção de contas e atendimento a participantes. Os caminhos de entrada e parâmetros de mídia contêm convites. Exclua esses caminhos dos logs de acesso ou configure o proxy para registrar somente a rota anonimizada. Apagar uma conta do provedor não apaga automaticamente objetos do Storage. Redija uma política adequada à sua instalação antes de abri-la. Este guia descreve o comportamento técnico, sem afirmar conformidade jurídica.
