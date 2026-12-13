import "server-only";
import { cookies } from "next/headers";
import { languageCookie, parseLanguage, translation } from "./i18n";

export async function readLanguage() {
  return parseLanguage((await cookies()).get(languageCookie)?.value);
}

export async function getTranslation() {
  return translation(await readLanguage());
}
