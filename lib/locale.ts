import "server-only";
import { cookies, headers } from "next/headers";
import { languageCookie, parseLanguage, translation, type Language } from "./i18n";
import { localeHeader } from "./site";

export async function readPublicLanguage(): Promise<Language | undefined> {
  const language = (await headers()).get(localeHeader);
  return language ? parseLanguage(language) : undefined;
}

export async function readLanguage() {
  return (await readPublicLanguage()) ?? parseLanguage((await cookies()).get(languageCookie)?.value);
}

export async function getTranslation() {
  return translation(await readLanguage());
}
