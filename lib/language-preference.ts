import { languageCookie, type Language } from "./i18n";

export function saveLanguagePreference(language: Language) {
  const secure = location.protocol === "https:" ? "; Secure" : "";
  document.cookie = `${languageCookie}=${language}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}
