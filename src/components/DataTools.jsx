import { useMemo, useState } from "react";
import { AlertTriangle, CheckCircle2, Database, Download, FileSpreadsheet, Loader2, Upload } from "lucide-react";
import { useStore } from "../lib/store.js";
import { importRecords } from "../lib/db.js";
import { exportCsv, exportExcel } from "../lib/exportData.js";
import { IMPORT_FIELDS, TEMPLATE_EXAMPLE, TEMPLATE_HEADER, guessMapping, planImport, readSpreadsheet } from "../lib/importData.js";
import { Button, Modal } from "./ui.jsx";
import { t, tn } from "../lib/i18n.js";

/** Personalizar → Os seus dados: exportar (Excel/CSV) e importar. */
export function DataSection() {
  const { data, statuses } = useStore();
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);

  async function excel() {
    setBusy(true);
    try {
      await exportExcel(data, statuses);
    } catch (e) {
      alert(e.message || String(e));
    }
    setBusy(false);
  }

  return (
    <section id="dados" className="card scroll-mt-20 space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <Database size={18} className="text-brand" /> {t("Os seus dados")}
        </h2>
        <p className="text-sm text-muted">
          {t("Os dados são da oficina: pode exportá-los quando quiser, para guardar uma cópia ou levar para outro programa.")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={excel} disabled={busy}>
          {busy ? <Loader2 size={16} className="animate-spin" /> : <FileSpreadsheet size={16} />} {t("Exportar para Excel")}
        </Button>
        <span className="text-xs text-subtle">{t("ou CSV:")}</span>
        {[
          ["clientes", t("Clientes")],
          ["veiculos", t("Veículos")],
          ["servicos", t("Serviços")],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => exportCsv(data, statuses, key)}
            className="inline-flex items-center gap-1 rounded-lg border border-line px-2.5 py-1.5 text-xs font-semibold text-ink-2 hover:border-brand/50"
          >
            <Download size={13} /> {label}
          </button>
        ))}
      </div>
      <div className="border-t border-line pt-4">
        <p className="mb-2 text-sm text-muted">
          {t("Já tem os clientes noutro programa ou numa folha de Excel? Importe-os de uma vez, com os veículos.")}
        </p>
        <Button variant="ghost" onClick={() => setImporting(true)}>
          <Upload size={16} /> {t("Importar clientes e veículos")}
        </Button>
      </div>
      {importing && <ImportWizard onClose={() => setImporting(false)} />}
    </section>
  );
}

async function downloadTemplate() {
  const { default: writeXlsxFile } = await import("write-excel-file/browser");
  const blob = await writeXlsxFile([
    TEMPLATE_HEADER.map((h) => ({ value: t(h), fontWeight: "bold" })),
    TEMPLATE_EXAMPLE.map((v) => (v === "" ? null : { value: v, type: typeof v === "number" ? Number : String })),
  ], { columns: TEMPLATE_HEADER.map(() => ({ width: 18 })) }).toBlob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${t("modelo-importacao")}.xlsx`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Assistente de importação: ficheiro -> colunas -> resumo -> importar. */
export function ImportWizard({ onClose }) {
  const { data, refresh, demoGuard } = useStore();
  const [sheets, setSheets] = useState(null);
  const [sheetIdx, setSheetIdx] = useState(0);
  const [mapping, setMapping] = useState([]);
  const [err, setErr] = useState("");
  const [reading, setReading] = useState(false);
  const [progress, setProgress] = useState(null); // { done, total } durante a gravação
  const [result, setResult] = useState(null);
  const [showSkipped, setShowSkipped] = useState(false);

  const sheet = sheets?.[sheetIdx];

  function pickSheet(list, idx) {
    setSheetIdx(idx);
    setMapping(guessMapping(list[idx].header));
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setErr("");
    setReading(true);
    try {
      const list = await readSpreadsheet(file);
      if (!list.length) throw new Error(t("O ficheiro está vazio."));
      // Várias folhas (p.ex. uma exportação do Carmaintrack): começa pela que tem matrículas.
      const best = Math.max(0, list.findIndex((s) => guessMapping(s.header).includes("plate")));
      setSheets(list);
      pickSheet(list, best);
    } catch (e2) {
      setErr(e2.unsupported ? t(e2.message) : t("Não foi possível ler o ficheiro: {error}", { error: e2.message || String(e2) }));
    }
    setReading(false);
  }

  const plan = useMemo(() => (sheet ? planImport(sheet.rows, mapping, data) : null), [sheet, mapping, data]);
  const mapped = new Set(mapping.filter(Boolean));
  const missing = sheet && !mapped.has("name") && !mapped.has("plate");

  async function run() {
    if (demoGuard()) return;
    setErr("");
    setProgress({ done: 0, total: plan.clients.length + plan.vehicles.length });
    try {
      const saved = await importRecords(plan, (done, total) => setProgress({ done, total }));
      await refresh();
      setResult({ clients: saved.clients.length, vehicles: saved.vehicles.length });
    } catch (e2) {
      setErr(e2.message || String(e2));
    }
    setProgress(null);
  }

  const setField = (i, field) =>
    setMapping((m) => m.map((f, j) => (j === i ? field : f === field && field ? "" : f)));

  return (
    <Modal title={t("Importar clientes e veículos")} onClose={progress ? () => {} : onClose} wide>
      {result ? (
        <div className="space-y-4 py-4 text-center">
          <CheckCircle2 size={40} className="mx-auto text-ok" />
          <p className="text-lg font-bold text-ink">{t("Importação concluída")}</p>
          <p className="text-sm text-muted">
            {tn(result.clients, "{n} cliente novo", "{n} clientes novos")} · {tn(result.vehicles, "{n} veículo novo", "{n} veículos novos")}
          </p>
          <Button onClick={onClose}>{t("Fechar")}</Button>
        </div>
      ) : !sheets ? (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            {t("Use um ficheiro Excel (.xlsx) ou CSV com uma linha por cliente e veículo. A primeira linha deve ter os títulos das colunas (Nome, Telemóvel, Matrícula, Marca, Modelo, ...). Os nomes das colunas não têm de ser exatamente estes: a seguir pode indicar o que é cada uma.")}
          </p>
          <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-line p-8 text-center hover:border-brand/50">
            {reading ? <Loader2 size={28} className="animate-spin text-brand" /> : <Upload size={28} className="text-brand" />}
            <span className="font-semibold text-ink">{t("Escolher ficheiro")}</span>
            <span className="text-xs text-subtle">.xlsx · .csv</span>
            <input type="file" accept=".xlsx,.csv,.txt,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="hidden" onChange={onFile} />
          </label>
          <button type="button" onClick={downloadTemplate} className="flex items-center gap-1.5 text-sm text-brand underline">
            <Download size={14} /> {t("Descarregar um modelo para preencher (.xlsx)")}
          </button>
          <p className="text-xs text-subtle">{t("Ficheiros .xls antigos: abra-os no Excel e guarde como .xlsx ou CSV.")}</p>
          {err && <p className="text-sm text-danger">{err}</p>}
        </div>
      ) : (
        <div className="space-y-5">
          {sheets.length > 1 && (
            <label className="block">
              <span className="label">{t("Folha")}</span>
              <select className="input" value={sheetIdx} onChange={(e) => pickSheet(sheets, Number(e.target.value))}>
                {sheets.map((s, i) => (
                  <option key={s.name + i} value={i}>
                    {s.name} ({tn(s.rows.length, "{n} linha", "{n} linhas")})
                  </option>
                ))}
              </select>
            </label>
          )}

          <div>
            <p className="label">{t("O que é cada coluna?")}</p>
            <div className="divide-y divide-line rounded-xl border border-line">
              {sheet.header.map((h, i) => {
                const sample = sheet.rows.find((r) => String(r[i] ?? "").trim())?.[i];
                return (
                  <div key={i} className="grid grid-cols-1 items-center gap-2 px-3 py-2 sm:grid-cols-[1fr_1fr]">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">{h || t("(sem título)")}</p>
                      <p className="truncate text-xs text-subtle">{sample instanceof Date ? sample.toISOString().slice(0, 10) : String(sample ?? "—")}</p>
                    </div>
                    <select
                      className="input !py-1.5 text-sm"
                      aria-label={t("Campo para a coluna {name}", { name: h })}
                      value={mapping[i] || ""}
                      onChange={(e) => setField(i, e.target.value)}
                    >
                      <option value="">{t("— Ignorar —")}</option>
                      {IMPORT_FIELDS.map((f) => (
                        <option key={f.id} value={f.id}>
                          {t(f.label)}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              })}
            </div>
          </div>

          {missing ? (
            <p className="flex items-start gap-2 rounded-xl bg-warn/10 p-3 text-sm text-warn">
              <AlertTriangle size={16} className="mt-0.5 shrink-0" /> {t("Indique pelo menos a coluna do nome do cliente ou da matrícula.")}
            </p>
          ) : (
            <div className="space-y-2 rounded-xl bg-ink/5 p-3 text-sm">
              <p className="font-semibold text-ink">
                {t("Vão ser criados {clients} e {vehicles}.", {
                  clients: tn(plan.clients.length, "{n} cliente", "{n} clientes"),
                  vehicles: tn(plan.vehicles.length, "{n} veículo", "{n} veículos"),
                })}
              </p>
              {plan.reused > 0 && (
                <p className="text-muted">
                  {tn(plan.reused, "{n} cliente já existia (mesmo telemóvel ou nome): os veículos ficam associados a ele.", "{n} clientes já existiam (mesmo telemóvel ou nome): os veículos ficam associados a eles.")}
                </p>
              )}
              {plan.skipped.length > 0 && (
                <div>
                  <button type="button" className="text-muted underline" onClick={() => setShowSkipped(!showSkipped)}>
                    {tn(plan.skipped.length, "{n} linha fica de fora", "{n} linhas ficam de fora")}
                  </button>
                  {showSkipped && (
                    <ul className="mt-1 max-h-40 overflow-y-auto text-xs text-subtle">
                      {plan.skipped.slice(0, 200).map((s) => (
                        <li key={s.line}>
                          {t("Linha {line}", { line: s.line })}: {t(s.reason, { plate: s.plate })}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
              <p className="text-xs text-subtle">{t("Nada do que já existe é alterado. As matrículas que já existem ficam de fora.")}</p>
            </div>
          )}

          {err && <p className="text-sm text-danger">{err}</p>}
          {progress && (
            <div className="h-2 overflow-hidden rounded-full bg-ink/10">
              <div className="h-full bg-brand transition-all" style={{ width: `${(progress.done / Math.max(1, progress.total)) * 100}%` }} />
            </div>
          )}
          <div className="flex flex-wrap justify-end gap-2">
            <Button variant="ghost" onClick={() => setSheets(null)} disabled={!!progress}>
              {t("Outro ficheiro")}
            </Button>
            <Button onClick={run} disabled={!!progress || missing || !plan || plan.clients.length + plan.vehicles.length === 0}>
              {progress ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />} {t("Importar")}
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
