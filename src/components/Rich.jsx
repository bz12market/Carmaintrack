/**
 * Texto traduzido com formatação simples: **negrito** e `código`.
 * Ex.: <Rich text={t("Use o **QZ Tray**, um programa gratuito.")} />
 */
export default function Rich({ text, boldClass = "text-ink" }) {
  return String(text ?? "")
    .split(/(\*\*[^*]+\*\*|`[^`]+`)/g)
    .map((part, i) => {
      if (part.startsWith("**") && part.endsWith("**"))
        return (
          <b key={i} className={boldClass}>
            {part.slice(2, -2)}
          </b>
        );
      if (part.startsWith("`") && part.endsWith("`"))
        return (
          <code key={i} className="rounded bg-ink/5 px-1">
            {part.slice(1, -1)}
          </code>
        );
      return part;
    });
}
