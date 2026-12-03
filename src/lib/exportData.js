// Exportar os dados da oficina para Excel (.xlsx, uma folha por tabela) ou CSV.
// Tudo é feito no browser: os dados não passam por nenhum servidor.
import { getLanguage, t } from "./i18n.js";
import { STATUS, filterList, portalUrl, vehicleName } from "./util.js";

const fmtISO = (iso) => (iso ? String(iso).slice(0, 10) : "");

/** Linhas de cada tabela: { clients, vehicles, services } -> { title, columns: [{ header, value(row) }], rows } */
function tables(data, statuses) {
  const clientById = Object.fromEntries(data.clients.map((c) => [c.id, c]));
  const vehicleById = Object.fromEntries(data.vehicles.map((v) => [v.id, v]));
  const platesOf = (clientId) =>
    data.vehicles
      .filter((v) => v.client_id === clientId)
      .map((v) => v.plate)
      .join(", ");

  return [
    {
      key: "clientes",
      title: t("Clientes"),
      rows: [...data.clients].sort((a, b) => a.name.localeCompare(b.name)),
      columns: [
        { header: t("Nome"), value: (c) => c.name },
        { header: t("Telemóvel"), value: (c) => c.phone || "" },
        { header: t("Email"), value: (c) => c.email || "" },
        { header: t("Veículos"), value: (c) => platesOf(c.id) },
        { header: t("Notas internas"), value: (c) => c.notes || "" },
        { header: t("Criado em"), value: (c) => fmtISO(c.created_at) },
      ],
    },
    {
      key: "veiculos",
      title: t("Veículos"),
      rows: [...data.vehicles].sort((a, b) => a.plate.localeCompare(b.plate)),
      columns: [
        { header: t("Matrícula"), value: (v) => v.plate },
        { header: t("Marca"), value: (v) => v.make || "" },
        { header: t("Modelo"), value: (v) => v.model || "" },
        { header: t("Ano"), value: (v) => v.year ?? "", type: Number },
        { header: t("Quilometragem"), value: (v) => v.current_km ?? "", type: Number },
        { header: t("Cliente"), value: (v) => clientById[v.client_id]?.name || "" },
        { header: t("Telemóvel"), value: (v) => clientById[v.client_id]?.phone || "" },
        { header: t("Estado"), value: (v) => STATUS[statuses[v.id]?.status || "none"].label },
        { header: t("Próxima revisão (km)"), value: (v) => statuses[v.id]?.nextKm ?? "", type: Number },
        { header: t("Próxima revisão (data)"), value: (v) => fmtISO(statuses[v.id]?.nextDate) },
        { header: t("Lembretes"), value: (v) => (v.reminders_enabled === false ? t("Não") : t("Sim")) },
        { header: t("Link do histórico"), value: (v) => portalUrl(v.public_token) },
      ],
    },
    {
      key: "servicos",
      title: t("Serviços"),
      rows: [...data.services].sort((a, b) => (b.date || "").localeCompare(a.date || "")),
      columns: [
        { header: t("Data"), value: (s) => fmtISO(s.date) },
        { header: t("Matrícula"), value: (s) => vehicleById[s.vehicle_id]?.plate || "" },
        { header: t("Veículo"), value: (s) => (vehicleById[s.vehicle_id] ? vehicleName(vehicleById[s.vehicle_id]) : "") },
        { header: t("Tipo de serviço"), value: (s) => t(s.title) },
        { header: t("Quilometragem"), value: (s) => s.km ?? "", type: Number },
        { header: t("Óleo"), value: (s) => s.oil || "" },
        { header: t("Filtros"), value: (s) => filterList(s.filters) },
        {
          header: t("Serviços adicionais"),
          value: (s) => (s.extras || []).map((x) => (x.note ? `${t(x.name)}: ${t(x.note)}` : t(x.name))).join("; "),
        },
        { header: t("Observações"), value: (s) => t(s.notes) || "" },
        { header: t("Próxima revisão (km)"), value: (s) => s.next_km ?? "", type: Number },
        { header: t("Próxima revisão (data)"), value: (s) => fmtISO(s.next_date) },
      ],
    },
  ];
}

const fileBase = (workshop) =>
  `carmaintrack-${(workshop?.name || "oficina")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()}-${new Date().toISOString().slice(0, 10)}`;

function download(blob, name) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Um ficheiro .xlsx com as folhas Clientes, Veículos e Serviços. */
export async function exportExcel(data, statuses) {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const sheets = tables(data, statuses).map((tb) => ({
    // O Excel não aceita mais de 31 caracteres nem alguns símbolos no nome da folha.
    sheet: tb.title.replace(/[\\/?*[\]:]/g, "").slice(0, 31),
    stickyRowsCount: 1,
    columns: tb.columns.map((c) => ({ width: Math.min(40, Math.max(10, c.header.length + 2)) })),
    data: [
      tb.columns.map((c) => ({ value: c.header, fontWeight: "bold" })),
      ...tb.rows.map((r) =>
        tb.columns.map((c) => {
          const value = c.value(r);
          return value === "" ? null : { value, type: c.type || String };
        })
      ),
    ],
  }));
  const blob = await writeXlsxFile(sheets).toBlob();
  download(blob, `${fileBase(data.workshop)}.xlsx`);
}

/** Separador do CSV: ";" nas línguas com vírgula decimal (é o que o Excel espera), "," em inglês. */
const csvSeparator = () => (getLanguage() === "en" ? "," : ";");

function csvCell(value, sep) {
  const s = value == null ? "" : String(value);
  return /["\n\r]/.test(s) || s.includes(sep) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Um CSV de uma tabela ("clientes", "veiculos" ou "servicos"). */
export function exportCsv(data, statuses, key) {
  const tb = tables(data, statuses).find((x) => x.key === key);
  const sep = csvSeparator();
  const lines = [tb.columns.map((c) => csvCell(c.header, sep)).join(sep)];
  for (const r of tb.rows) lines.push(tb.columns.map((c) => csvCell(c.value(r), sep)).join(sep));
  // BOM: o Excel reconhece o UTF-8 (acentos) ao abrir o ficheiro.
  download(new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }), `${fileBase(data.workshop)}-${key}.csv`);
}
