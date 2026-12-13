import { Brand } from "@/components/brand";
import { translation, type Language } from "@/lib/i18n";

export function PrivacyDocument({ language }: { language: Language }) {
  const t = translation(language);
  const english = language === "en";
  return <main id="conteudo" className="public-document">
    <Brand href={english ? "/" : "/pt-br"} />
    <h1>{t("Privacidade nas sessões")}</h1>
    <h2>{t("Contas e convites")}</h2>
    <p>{t("O serviço de autenticação guarda o cadastro do mestre. O Director guarda suas campanhas, configurações e arquivos. Jogadores usam um nome de exibição e um convite. Espectadores entram pelo link fornecido pelo mestre. Cookies privados mantêm o acesso e o vínculo com a sessão.")}</p>
    <h2>{t("Câmeras, microfones e mapas")}</h2>
    <p>{t("O navegador pede acesso aos dispositivos escolhidos. A mídia é transmitida pelo LiveKit aos participantes autorizados. O Director RPG não inicia gravações ou guarda as chamadas automaticamente. As músicas e imagens importadas para a biblioteca ficam no armazenamento da instalação.")}</p>
    <p>{t("Ao ocultar um tabletop compartilhado, o estúdio retira a publicação de vídeo e mantém a captura no navegador do mestre. Quem já recebeu um endereço de iframe pode continuar a acessá-lo diretamente no serviço externo.")}</p>
    <h2>{t("Instalação e saída")}</h2>
    <p>{t("O operador escolhe os provedores, retenção de logs e backups. Feche a sessão ou use ")}<strong>{t("Sair da sessão")}</strong>{t(" para desligar seu envio de áudio e vídeo. Para solicitar informações sobre armazenamento ou exclusão, procure o operador da instalação.")}</p>
    <p><a href={english ? "/privacidade" : "/privacy"} lang={english ? "pt-BR" : "en"}>{english ? "Português" : "English"}</a></p>
  </main>;
}
