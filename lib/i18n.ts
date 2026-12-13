import { english } from "./messages.ts";

export const version = "0.1.0";
export const languageCookie = "director_language";
export const languages = [["en", "English"], ["pt-BR", "Português"]] as const;
export type Language = typeof languages[number][0];

export function parseLanguage(value?: string): Language {
  return value === "pt-BR" ? "pt-BR" : "en";
}

export function translation(language: Language) {
  return (text: string, values?: Record<string, string | number>) => {
    const key = text.trim();
    const template = language === "en" && Object.hasOwn(english, key) ? text.replace(key, () => english[key]) : text;
    return values ? template.replace(/\{(\w+)\}/g, (key, name) => Object.hasOwn(values, name) ? String(values[name]) : key) : template;
  };
}
