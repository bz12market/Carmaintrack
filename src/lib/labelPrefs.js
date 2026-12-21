// Opções de impressão das etiquetas (tamanho, modo, papel, cópias). Dependem
// da impressora deste computador, por isso ficam no browser e não na conta.
const KEY = "carmaintrack-label-prefs";
// layout: desenho "auto" (conforme o tamanho), "horizontal" ou "vertical" (ver labelLayout em Label.jsx).
// brand: no topo da etiqueta, só o nome ("name") ou só o logótipo ("logo").
const DEFAULTS = { size: "100x60", mode: "mono", paper: "roll", copies: 1, layout: "auto", brand: "name" };

export function readLabelPrefs() {
  try {
    const prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY)) };
    // "both" (logótipo e nome) deixou de existir.
    if (prefs.brand !== "logo") prefs.brand = "name";
    return prefs;
  } catch {
    return DEFAULTS;
  }
}

export function saveLabelPrefs(prefs) {
  try {
    localStorage.setItem(KEY, JSON.stringify(prefs));
  } catch {
    /* ignora */
  }
}
