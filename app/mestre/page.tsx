"use client";

import { useEffect, useRef, useState } from "react";
import { Brand } from "@/components/brand";
import { api, message } from "@/lib/client";
import { useTranslation } from "@/components/language";

export default function MasterLink() {
  const t = useTranslation();
  const started = useRef(false);
  const [status, setStatus] = useState("Validando o link privado…");
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const key = window.location.hash.slice(1);
    window.history.replaceState(null, "", window.location.pathname);
    void api({ action: "masterAccess", key }).then(() => {
      window.location.replace("/estudio");
    }).catch(error => setStatus(key ? message(error) : "Abra o endereço completo do seu link privado."));
  }, []);
  return <main className="access-shell"><section className="access-card panel">
    <Brand showVersion /><h1>{t("Acesso do mestre")}</h1><p role="status">{t(status)}</p>
  </section></main>;
}
