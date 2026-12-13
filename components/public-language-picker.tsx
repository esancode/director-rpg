"use client";

import { languages, parseLanguage, type Language } from "@/lib/i18n";
import { saveLanguagePreference } from "@/lib/language-preference";

export function PublicLanguagePicker({ language, paths, label }: {
  language: Language; paths: Record<Language, string>; label: string;
}) {
  return <label className="language-picker">{label}
    <select defaultValue={language} onChange={event => {
      const next = parseLanguage(event.target.value);
      saveLanguagePreference(next);
      location.assign(paths[next]);
    }}>
      {languages.map(([id, name]) => <option key={id} value={id} lang={id}>{name}</option>)}
    </select>
  </label>;
}
