// Verifica as traduções: `npm run i18n`.
// Junta os textos marcados com t("..."), k("...") e tn(n, "...", "...") em src/
// e as mensagens de erro do servidor (HttpError) em api/, e diz o que falta
// em cada src/locales/<língua>.js e o que já não é usado.
// pt-BR só precisa das chaves que mudam face a Portugal: não se listam as que faltam.
// Termina com código 1 se faltar alguma tradução (útil em CI).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));

function files(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) {
      if (name !== "locales" && name !== "node_modules") files(p, out);
    } else if (/\.(jsx?|mjs)$/.test(name)) out.push(p);
  }
  return out;
}

// Lê um literal de string ("..." ou '...') a partir de src[i]; devolve [texto, fim] ou null.
function readString(src, i) {
  while (/\s/.test(src[i])) i++;
  const q = src[i];
  if (q !== '"' && q !== "'") return null;
  let s = "";
  for (i++; i < src.length; i++) {
    const c = src[i];
    if (c === "\\") {
      const n = src[++i];
      s += n === "n" ? "\n" : n === "t" ? "\t" : n;
    } else if (c === q) return [s, i + 1];
    else s += c;
  }
  return null;
}

// Salta o primeiro argumento (até à vírgula ao nível de topo).
function skipArg(src, i) {
  let depth = 0;
  for (; i < src.length; i++) {
    const c = src[i];
    if ("([{".includes(c)) depth++;
    else if (")]}".includes(c)) depth--;
    else if (c === "," && depth === 0) return i + 1;
    if (depth < 0) return -1;
  }
  return -1;
}

const keys = new Map(); // chave -> primeiro sítio onde aparece
const add = (key, file) => keys.has(key) || keys.set(key, relative(root, file));

for (const file of files(join(root, "src"))) {
  if (file.endsWith(join("lib", "i18n.js"))) continue;
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/(?<![\w.$])(t|k|tn)\(/g)) {
    let i = m.index + m[0].length;
    if (m[1] === "tn") {
      i = skipArg(src, i);
      if (i < 0) continue;
      for (let n = 0; n < 2; n++) {
        const r = readString(src, i);
        if (!r) break;
        add(r[0], file);
        i = r[1];
        while (/\s/.test(src[i])) i++;
        if (src[i] === ",") i++;
      }
    } else {
      const r = readString(src, i);
      if (r) add(r[0], file);
    }
  }
}
for (const file of files(join(root, "api"))) {
  const src = readFileSync(file, "utf8");
  for (const m of src.matchAll(/HttpError\(\s*\d+\s*,|\berror:/g)) {
    const r = readString(src, m.index + m[0].length);
    if (r) add(r[0], file);
  }
}

const placeholders = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");

let missingTotal = 0;
for (const lang of ["en", "es", "fr", "de", "pt-BR"]) {
  const dict = (await import(join(root, "src", "locales", `${lang}.js`))).default;
  const missing = lang === "pt-BR" ? [] : [...keys.keys()].filter((key) => !(key in dict));
  const unused = Object.keys(dict).filter((key) => !keys.has(key));
  const badVars = Object.entries(dict).filter(([key, v]) => keys.has(key) && placeholders(key) !== placeholders(v));
  missingTotal += missing.length + badVars.length;
  console.log(`\n${lang}: ${Object.keys(dict).length} traduções, ${missing.length} em falta, ${unused.length} sem uso`);
  for (const key of missing) console.log(`  falta  ${JSON.stringify(key)}  (${keys.get(key)})`);
  for (const [key] of badVars) console.log(`  {variáveis} diferentes  ${JSON.stringify(key)}`);
  for (const key of unused) console.log(`  sem uso  ${JSON.stringify(key)}`);
}
console.log(`\n${keys.size} textos marcados para tradução.`);
process.exit(missingTotal ? 1 : 0);
