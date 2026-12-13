"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { languageCookie, languages, parseLanguage, translation, type Language } from "@/lib/i18n";

const LocaleContext = createContext<{
  language: Language;
  changeLanguage: (language: Language) => void;
  t: ReturnType<typeof translation>;
} | null>(null);

export function LanguageProvider({ initial, children }: { initial: Language; children: ReactNode }) {
  const [language, setLanguage] = useState(initial);
  const router = useRouter();
  const changeLanguage = useCallback((next: Language) => {
    document.cookie = `${languageCookie}=${next}; Path=/; Max-Age=31536000; SameSite=Lax${location.protocol === "https:" ? "; Secure" : ""}`;
    document.documentElement.lang = next;
    setLanguage(next);
    router.refresh();
  }, [router]);
  const value = useMemo(() => ({ language, changeLanguage, t: translation(language) }), [language, changeLanguage]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

function useLanguage() {
  const locale = useContext(LocaleContext);
  if (!locale) throw new Error("LanguageProvider is missing.");
  return locale;
}

export function useTranslation() {
  return useLanguage().t;
}

export function LanguagePicker() {
  const { language, changeLanguage, t } = useLanguage();
  return <label className="language-picker">{t("Idioma")}
    <select aria-label={t("Idioma")} value={language} onChange={event => changeLanguage(parseLanguage(event.target.value))}>
      {languages.map(([id, name]) => <option key={id} value={id} lang={id}>{name}</option>)}
    </select>
  </label>;
}
