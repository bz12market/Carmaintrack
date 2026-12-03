import { Globe } from "lucide-react";
import { LANGUAGES, setLanguage, t, useLanguage } from "../lib/i18n.js";

/**
 * Escolha da língua. "compact" mostra só o globo e o código (PT, EN, ...),
 * para cabeçalhos; sem compact é um campo normal (Personalizar).
 */
export default function LanguageSelect({ compact = false, className = "" }) {
  const lang = useLanguage();
  const select = (
    <select
      value={lang}
      onChange={(e) => setLanguage(e.target.value)}
      aria-label={t("Idioma")}
      data-language-select
      className={
        compact
          ? "absolute inset-0 cursor-pointer opacity-0"
          : "input"
      }
    >
      {LANGUAGES.map((l) => (
        <option key={l.code} value={l.code} lang={l.code}>
          {l.name}
        </option>
      ))}
    </select>
  );
  if (!compact) return select;
  return (
    <span
      className={`relative inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm font-semibold text-muted hover:bg-ink/10 hover:text-ink ${className}`}
      title={t("Idioma")}
    >
      <Globe size={16} />
      {LANGUAGES.find((l) => l.code === lang)?.short}
      {select}
    </span>
  );
}
