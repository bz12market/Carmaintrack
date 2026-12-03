import { useSyncExternalStore } from "react";
import ptBR from "../locales/pt-BR.js";
import es from "../locales/es.js";
import en from "../locales/en.js";
import fr from "../locales/fr.js";
import de from "../locales/de.js";

/*
 * Traduções. O texto em português de Portugal é a própria chave:
 *   t("Guardar")                      -> "Save" em inglês
 *   t("Faltam {n} dias", { n: 3 })    -> "3 days left"
 *   tn(n, "{n} registo", "{n} registos")
 * As outras línguas estão em src/locales/<código>.js. Uma chave sem tradução
 * aparece em português; `npm run i18n` lista as que faltam.
 * k("...") só marca um texto para tradução (p.ex. nomes guardados na base de
 * dados, como os filtros) e devolve-o igual: traduz-se ao mostrar, com t().
 */

export const LANGUAGES = [
  { code: "pt-PT", name: "Português (Portugal)", short: "PT" },
  { code: "pt-BR", name: "Português (Brasil)", short: "BR" },
  { code: "es", name: "Español", short: "ES" },
  { code: "en", name: "English", short: "EN" },
  { code: "fr", name: "Français", short: "FR" },
  { code: "de", name: "Deutsch", short: "DE" },
];
export const DEFAULT_LANGUAGE = "pt-PT";
const FALLBACK_LANGUAGE = "en"; // browser numa língua que a app não tem

const DICTS = { "pt-BR": ptBR, es, en, fr, de };
// Formatação de datas e números em cada língua.
const INTL = { "pt-PT": "pt-PT", "pt-BR": "pt-BR", es: "es-ES", en: "en-GB", fr: "fr-FR", de: "de-DE" };

const STORAGE_KEY = "carmaintrack-lang";
const isLang = (code) => LANGUAGES.some((l) => l.code === code);

/** Primeira língua do browser que a app tem (pt-BR, pt-PT, es, en, fr, de). */
export function detectLanguage(list) {
  const tags = list ?? (typeof navigator === "undefined" ? [] : navigator.languages?.length ? navigator.languages : [navigator.language]);
  for (const raw of tags) {
    const tag = String(raw || "").toLowerCase();
    if (!tag) continue;
    if (tag === "pt-br") return "pt-BR";
    if (tag.startsWith("pt")) return "pt-PT"; // pt, pt-PT, pt-AO, pt-MZ, ...
    const base = tag.split("-")[0];
    if (isLang(base)) return base;
  }
  return FALLBACK_LANGUAGE;
}

function readSaved() {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    return isLang(v) ? v : null;
  } catch {
    return null;
  }
}

let current = readSaved() || detectLanguage();
const listeners = new Set();
syncDocument();

function syncDocument() {
  if (typeof document !== "undefined") document.documentElement.lang = current;
}

export const getLanguage = () => current;
export const intlLocale = () => INTL[current];
/** A pessoa escolheu uma língua (fica guardada neste browser)? */
export const hasSavedLanguage = () => !!readSaved();

/** Muda a língua e guarda a escolha neste browser. */
export function setLanguage(code) {
  if (!isLang(code)) return;
  current = code;
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* modo privado: fica só nesta visita */
  }
  syncDocument();
  listeners.forEach((fn) => fn());
}

/** Hook: re-desenha o componente quando a língua muda. */
export function useLanguage() {
  return useSyncExternalStore(
    (fn) => (listeners.add(fn), () => listeners.delete(fn)),
    () => current,
    () => current
  );
}

function lookup(key) {
  if (current === DEFAULT_LANGUAGE) return key;
  return DICTS[current]?.[key] ?? key;
}

const fill = (text, vars) =>
  vars ? text.replace(/\{(\w+)\}/g, (m, name) => (vars[name] == null ? m : String(vars[name]))) : text;

export function t(key, vars) {
  if (key == null || key === "") return key;
  return fill(lookup(key), vars);
}

/** Singular/plural: tn(3, "{n} dia", "{n} dias"). */
export function tn(n, one, other, vars) {
  return t(n === 1 ? one : other, { n, ...vars });
}

export const k = (key) => key;

/** Data curta no formato da língua (27/11/2026, 11/27/2026, 27.11.2026, ...). */
export function formatDate(iso, options = { day: "2-digit", month: "2-digit", year: "numeric" }) {
  if (!iso) return "—";
  const d = new Date(`${String(iso).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(d.getTime())) return "—";
  return new Intl.DateTimeFormat(intlLocale(), options).format(d);
}

export const formatNumber = (n, options) => new Intl.NumberFormat(intlLocale(), options).format(n);

export const formatMoney = (amount, currency = "EUR") =>
  formatNumber(amount, { style: "currency", currency, minimumFractionDigits: amount % 1 ? 2 : 0 });
