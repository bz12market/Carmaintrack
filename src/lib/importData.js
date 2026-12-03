// Importar clientes e veículos de um ficheiro Excel (.xlsx) ou CSV.
// 1) readSpreadsheet(file) -> folhas [{ name, rows: [[...]] }]
// 2) guessMapping(header) -> { coluna: campo } (o utilizador pode corrigir)
// 3) planImport(rows, mapping, data) -> o que vai ser criado e o que fica de fora
// 4) db.importRecords(plan) grava (ver src/lib/db.js)
import { normalizePlate } from "./util.js";
import { k } from "./i18n.js";

export const IMPORT_FIELDS = [
  { id: "name", label: k("Nome do cliente") },
  { id: "phone", label: k("Telemóvel") },
  { id: "email", label: k("Email") },
  { id: "plate", label: k("Matrícula") },
  { id: "make", label: k("Marca") },
  { id: "model", label: k("Modelo") },
  { id: "year", label: k("Ano") },
  { id: "km", label: k("Quilometragem") },
  { id: "notes", label: k("Notas internas") },
];

// Nomes de coluna habituais (sem acentos, minúsculas), em várias línguas.
// A ordem dos campos conta: os mais específicos primeiro ("Telemóvel do cliente" é telefone, não nome).
const SYNONYMS = {
  plate: ["matricula", "matriculas", "placa", "plate", "registration", "reg", "license plate", "immatriculation", "kennzeichen", "targa"],
  phone: ["telemovel", "telefone", "telemovel / whatsapp", "phone", "mobile", "movil", "celular", "telefono", "tel", "tlm", "telephone", "portable", "handy", "whatsapp", "contacto", "contato", "telefon", "mobil", "handynummer", "mobilnummer"],
  email: ["email", "e-mail", "mail", "correo", "correio eletronico"],
  km: ["km", "kms", "quilometragem", "quilometros", "kilometragem", "mileage", "odometer", "kilometraje", "kilometrage", "kilometerstand"],
  year: ["ano", "year", "annee", "baujahr", "jahr", "ano do veiculo"],
  make: ["marca", "make", "brand", "marque", "marke", "hersteller"],
  model: ["modelo", "model", "modele", "modell", "viatura", "versao"],
  notes: ["notas", "notas internas", "notes", "observacoes", "obs", "comentarios", "comments", "remarques", "notizen", "bemerkungen"],
  name: ["nome", "nome do cliente", "cliente", "name", "customer", "client", "nombre", "nom", "kunde", "kundenname", "proprietario", "owner", "titular"],
};

export const normHeader = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[_.:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Adivinha o campo de cada coluna pelo título. Devolve um array (índice da coluna -> campo ou ""). */
export function guessMapping(header) {
  const cols = header.map(normHeader);
  const mapping = cols.map(() => "");
  const taken = new Set();
  // 1.º títulos iguais a um sinónimo; 2.º títulos que contêm um sinónimo (palavra inteira).
  for (const pass of ["exact", "contains"]) {
    for (const [field, words] of Object.entries(SYNONYMS)) {
      if (taken.has(field)) continue;
      const i = cols.findIndex(
        (c, idx) =>
          !mapping[idx] &&
          c &&
          words.some((w) => (pass === "exact" ? c === w : new RegExp(`(^|[^a-z])${w.replace(/[-/]/g, "\\$&")}([^a-z]|$)`).test(c)))
      );
      if (i >= 0) {
        mapping[i] = field;
        taken.add(field);
      }
    }
  }
  return mapping;
}

const text = (v) => (v == null ? "" : v instanceof Date ? v.toISOString().slice(0, 10) : String(v).trim());
const toInt = (v) => {
  const n = parseInt(String(v ?? "").replace(/[^\d]/g, ""), 10);
  return Number.isFinite(n) ? n : null;
};
/** Últimos 9 algarismos: o mesmo número com ou sem +351 é o mesmo cliente. */
const phoneKey = (p) => String(p || "").replace(/\D/g, "").slice(-9);

/**
 * Decide o que importar. Não altera nada do que já existe:
 *  - um veículo com uma matrícula que já existe (ou repetida no ficheiro) fica de fora;
 *  - o cliente é reaproveitado se já existir um com o mesmo telemóvel ou, sem telemóvel, o mesmo nome.
 * Devolve { clients: [{ ref, name, phone, email, notes }], vehicles: [{ plate, ..., clientRef }], skipped: [{ line, reason }] }
 * clientRef é o id de um cliente existente ou o `ref` de um cliente novo.
 */
export function planImport(rows, mapping, data) {
  const col = Object.fromEntries(mapping.map((f, i) => [f, i]).filter(([f]) => f));
  const get = (row, field) => (col[field] == null ? "" : text(row[col[field]]));

  const byPhone = new Map();
  const byName = new Map();
  for (const c of data.clients) {
    if (phoneKey(c.phone).length >= 6) byPhone.set(phoneKey(c.phone), c.id);
    byName.set(c.name.trim().toLowerCase(), c.id);
  }
  const plates = new Set(data.vehicles.map((v) => normalizePlate(v.plate)));

  const clients = [];
  const vehicles = [];
  const skipped = [];
  let reused = 0;

  rows.forEach((row, i) => {
    const line = i + 2; // linha 1 = títulos
    const name = get(row, "name");
    const phone = get(row, "phone");
    const plate = normalizePlate(get(row, "plate"));
    if (!name && !plate) {
      if (row.some((v) => text(v))) skipped.push({ line, reason: k("sem nome nem matrícula") });
      return;
    }

    let clientRef = null;
    if (name || phone) {
      const pk = phoneKey(phone);
      clientRef = (pk.length >= 6 && byPhone.get(pk)) || (name && !pk && byName.get(name.toLowerCase())) || null;
      if (clientRef && !clients.some((c) => c.ref === clientRef)) reused++;
      if (!clientRef && name) {
        const ref = `new-${clients.length}`;
        clients.push({ ref, name, phone: phone || null, email: get(row, "email") || null, notes: get(row, "notes") || null });
        clientRef = ref;
        if (pk.length >= 6) byPhone.set(pk, ref);
        byName.set(name.toLowerCase(), ref);
      }
    }

    if (!plate) return; // só cliente
    if (plates.has(plate)) {
      skipped.push({ line, reason: k("matrícula {plate} já existe"), plate });
      return;
    }
    plates.add(plate);
    const year = toInt(get(row, "year"));
    vehicles.push({
      plate,
      make: get(row, "make") || null,
      model: get(row, "model") || null,
      year: year && year >= 1900 && year <= 2100 ? year : null,
      current_km: toInt(get(row, "km")) ?? 0,
      clientRef,
    });
  });

  return { clients, vehicles, skipped, reused };
}

// --- Leitura dos ficheiros -----------------------------------------------------

/** Divide um CSV (aspas, separador ; , ou tabulação). */
export function parseCsv(content) {
  const firstLine = content.split(/\r?\n/, 1)[0] || "";
  const sep = [";", ",", "\t"].reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best), ";");
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < content.length; i++) {
    const c = content[i];
    if (quoted) {
      if (c === '"' && content[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && content[i + 1] === "\n") i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

/** Texto de um ficheiro: UTF-8, ou Windows-1252 (CSV antigos do Excel) se o UTF-8 não for válido. */
async function readText(file) {
  const buf = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(buf);
  }
}

const notEmpty = (rows) => rows.filter((r) => r.some((v) => text(v)));

/** Folhas do ficheiro: [{ name, header, rows }] (a primeira linha com conteúdo são os títulos). */
export async function readSpreadsheet(file) {
  const name = file.name.toLowerCase();
  let sheets;
  if (name.endsWith(".csv") || name.endsWith(".txt") || file.type === "text/csv") {
    sheets = [{ name: file.name, data: parseCsv(await readText(file)) }];
  } else if (name.endsWith(".xlsx")) {
    const { default: readXlsxFile } = await import("read-excel-file/browser");
    sheets = (await readXlsxFile(file)).map((s) => ({ name: s.sheet, data: s.data }));
  } else {
    const err = new Error(k("Formato não suportado. Use um ficheiro Excel (.xlsx) ou CSV."));
    err.unsupported = true;
    throw err;
  }
  return sheets
    .map((s) => {
      const rows = notEmpty(s.data);
      return { name: s.name, header: (rows[0] || []).map(text), rows: rows.slice(1) };
    })
    .filter((s) => s.header.length);
}

/** Modelo para preencher: títulos e uma linha de exemplo. */
export const TEMPLATE_HEADER = [k("Nome"), k("Telemóvel"), k("Email"), k("Matrícula"), k("Marca"), k("Modelo"), k("Ano"), k("Quilometragem"), k("Notas internas")];
export const TEMPLATE_EXAMPLE = ["Inês Martins", "912 345 678", "ines@exemplo.pt", "AA-12-BC", "Renault", "Clio 1.0 TCe", 2019, 84500, ""];
