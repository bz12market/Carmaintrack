// Traduções sem estado (sem browser nem React): t() de i18n.js usa-as com a
// língua escolhida; o servidor (api/cron.js) usa-as com a língua da oficina.
import ptBR from "../locales/pt-BR.js";
import es from "../locales/es.js";
import en from "../locales/en.js";
import fr from "../locales/fr.js";
import de from "../locales/de.js";

export const DICTS = { "pt-BR": ptBR, es, en, fr, de };
// Formatação de datas e números em cada língua.
export const INTL = { "pt-PT": "pt-PT", "pt-BR": "pt-BR", es: "es-ES", en: "en-GB", fr: "fr-FR", de: "de-DE" };

export const fill = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, name) => (vars[name] == null ? m : String(vars[name]))) : text;

/** Texto em `lang` (o português de Portugal é a própria chave). */
export function translate(lang, key, vars) {
  if (key == null || key === "") return key;
  return fill(DICTS[lang]?.[key] ?? key, vars);
}
