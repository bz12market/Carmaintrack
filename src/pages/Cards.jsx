import { useEffect, useRef, useState } from "react";
import QRCode from "qrcode";
import { Printer, Download, Search, Info, Check, AlertTriangle, Loader2, RotateCw, ImageDown, Share2, Smartphone, X } from "lucide-react";
import { useStore } from "../lib/store.js";
import { portalUrl, vehicleName } from "../lib/util.js";
import { Empty, Link, Plate } from "../components/ui.jsx";
import Label, { PrintedLabel, allSizes, isVertical, labelLayout } from "../components/Label.jsx";
import { readLabelPrefs, saveLabelPrefs } from "../lib/labelPrefs.js";
import { directPrintReady, labelsToImages, printLabelsDirect, readPrintPrefs, waitForLabels } from "../lib/directPrint.js";
import { t, tn } from "../lib/i18n.js";


// Telemóveis e tablets: o browser só imprime em impressoras de rede/AirPrint,
// não nas impressoras de etiquetas Bluetooth (Niimbot, Phomemo, ...).
const isMobile = () =>
  typeof navigator !== "undefined" &&
  (/Android|iPhone|iPad|iPod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));

const b64ToFile = (b64, name) => new File([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))], name, { type: "image/png" });

function Choice({ value, onChange, options }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([id, l]) => (
        <button
          key={id}
          type="button"
          onClick={() => onChange(id)}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${value === id ? "bg-brand text-on-brand" : "bg-ink/5 text-ink-2"}`}
        >
          {l}
        </button>
      ))}
    </div>
  );
}

export default function Cards() {
  const { data, statuses, clientOf } = useStore();
  const params = new URLSearchParams(window.location.search);
  const initial = params.get("v");
  const [selected, setSelected] = useState(() => new Set(initial ? [initial] : []));
  const [q, setQ] = useState("");
  const [prefs, setPrefsState] = useState(readLabelPrefs);
  const [printing, setPrinting] = useState(null); // { busy } | { ok } | { error }
  const directRef = useRef(null);
  const printPrefs = readPrintPrefs();
  // A impressão direta envia uma etiqueta por página: só se aplica ao rolo.
  const direct = directPrintReady(printPrefs) && prefs.paper === "roll";

  const setPrefs = (patch) => {
    const next = { ...prefs, ...patch };
    setPrefsState(next);
    saveLabelPrefs(next);
  };

  const sizes = allSizes(data.workshop);
  // size: a etiqueta como está no rolo; design: o desenho (rodado se a orientação escolhida for a outra).
  const size = sizes.find((s) => s.id === prefs.size) || sizes[0];
  const { rotate, design } = labelLayout(size, prefs.layout);
  const square = size.w === size.h;
  const needle = q.trim().toLowerCase().replace(/-/g, "");
  const list = [...data.vehicles]
    .sort((a, b) => a.plate.localeCompare(b.plate))
    .filter(
      (v) =>
        !needle ||
        [v.plate.replace(/-/g, ""), v.make, v.model, clientOf(v)?.name]
          .filter(Boolean)
          .some((x) => x.toLowerCase().includes(needle))
    );
  const chosen = data.vehicles.filter((v) => selected.has(v.id));
  const copies = Math.max(1, Math.min(20, prefs.copies || 1));
  const toPrint = chosen.flatMap((v) => Array.from({ length: copies }, (_, i) => ({ v, key: `${v.id}-${i}` })));

  const toggle = (id) =>
    setSelected((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  // Imagens das etiquetas (PNG com o tamanho exato), para imprimir pela app da
  // impressora (Niimbot e similares). Em dois passos: o iPhone só deixa abrir a
  // folha "Partilhar" logo a seguir a um toque, não depois de gerar as imagens.
  const [images, setImages] = useState(null); // [{ file, url }]
  const mobile = isMobile();

  async function makeImages() {
    setPrinting({ busy: true });
    try {
      const nodes = await waitForLabels(directRef.current);
      const data64 = await labelsToImages(nodes, readPrintPrefs().dpi || 203, rotate);
      images?.forEach((im) => URL.revokeObjectURL(im.url));
      setImages(
        data64.map((b64, i) => {
          const file = b64ToFile(b64, `etiqueta-${chosen[i].plate}-${size.w}x${size.h}.png`);
          return { file, url: URL.createObjectURL(file) };
        })
      );
      setPrinting(null);
    } catch (err) {
      setPrinting({ error: err.message || String(err) });
    }
  }

  async function shareImages() {
    const files = images.map((im) => im.file);
    try {
      await navigator.share({ files });
    } catch (err) {
      if (err.name !== "AbortError") setPrinting({ error: err.message || String(err) });
    }
  }
  const canShare = !!images && typeof navigator !== "undefined" && !!navigator.canShare?.({ files: images.map((im) => im.file) });

  async function print() {
    if (!direct) return window.print();
    setPrinting({ busy: true });
    try {
      const nodes = await waitForLabels(directRef.current);
      const { printer, count } = await printLabelsDirect(nodes, { size, mode: prefs.mode, copies, rotate });
      setPrinting({ ok: tn(count, "{n} etiqueta enviada para {printer}.", "{n} etiquetas enviadas para {printer}.", { printer }) });
    } catch (err) {
      setPrinting({ error: err.message || String(err) });
    }
  }

  // Vindo de "Imprimir etiqueta" (ficha do veículo), imprime logo se a impressão direta estiver ligada.
  const autoPrint = params.get("imprimir") === "1";
  const autoPrinted = useRef(false);
  useEffect(() => {
    if (!autoPrinted.current && autoPrint && direct && chosen.length) {
      autoPrinted.current = true; // só uma vez, mesmo que o efeito corra duas vezes
      print();
    }
    // Só ao abrir a página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function download(v) {
    const url = await QRCode.toDataURL(portalUrl(v.public_token), { margin: 2, width: 1024 });
    const a = document.createElement("a");
    a.href = url;
    a.download = `qr-${v.plate}.png`;
    a.click();
  }

  if (data.vehicles.length === 0) return <Empty title={t("Ainda não há veículos")} />;

  // Rolo: cada etiqueta é uma página com o tamanho exato da etiqueta.
  // A4: etiquetas lado a lado numa folha de autocolantes.
  const pageCss =
    prefs.paper === "roll"
      ? `@page { size: ${size.w}mm ${size.h}mm; margin: 0; }
         .print-sheet > * { break-after: page; page-break-after: always; }
         .print-sheet > *:last-child { break-after: auto; page-break-after: auto; }
         .print-sheet .carmaintrack-label { border-radius: 0 !important; }`
      : `@page { size: A4; margin: 8mm; }
         .print-sheet { display: flex !important; flex-wrap: wrap; gap: 3mm; }
         .print-sheet > * { break-inside: avoid; }`;

  return (
    <div className="space-y-6">
      <style>{`@media print { ${pageCss} }`}</style>

      <div className="print:hidden space-y-5">
        <p className="text-sm text-muted">
          {t("Cada veículo tem um código QR único que abre o seu histórico digital. Imprima a etiqueta e cole-a no interior do para-brisas, em vez do autocolante de papel, ou entregue-a como cartão.")}
        </p>

        <section className="card grid gap-4 p-4 lg:grid-cols-2">
          <div className="space-y-3">
            <div>
              <span className="label">{t("Tipo de impressora")}</span>
              <Choice
                value={prefs.mode}
                onChange={(mode) => setPrefs({ mode })}
                options={[
                  ["mono", t("Térmica (preto e branco)")],
                  ["color", t("A cores")],
                ]}
              />
            </div>
            <div>
              <span className="label">{t("Papel")}</span>
              <Choice
                value={prefs.paper}
                onChange={(paper) => setPrefs({ paper })}
                options={[
                  ["roll", t("Rolo de etiquetas")],
                  ["a4", t("Folha A4 de autocolantes")],
                ]}
              />
            </div>
          </div>
          <div className="space-y-3">
            <div>
              <span className="label">{t("Tamanho da etiqueta")}</span>
              <select className="input" value={prefs.size} onChange={(e) => setPrefs({ size: e.target.value })}>
                {[
                  [t("Horizontais"), sizes.filter((s) => !s.custom && !isVertical(s))],
                  [t("Verticais"), sizes.filter((s) => !s.custom && isVertical(s))],
                  [t("Personalizados"), sizes.filter((s) => s.custom)],
                ]
                  .filter(([, list]) => list.length)
                  .map(([group, list]) => (
                    <optgroup key={group} label={group}>
                      {list.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.name} — {t(s.hint)}
                        </option>
                      ))}
                    </optgroup>
                  ))}
              </select>
              <Link to="/personalizar#etiquetas" className="mt-1 inline-block text-xs font-medium text-brand hover:underline">
                {t("+ Criar um tamanho personalizado")}
              </Link>
            </div>
            <div>
              <span className="label">{t("No topo da etiqueta")}</span>
              <Choice
                value={prefs.brand || "both"}
                onChange={(brand) => setPrefs({ brand })}
                options={[
                  ["both", t("Logótipo e nome")],
                  ["name", t("Só o nome")],
                  ["logo", t("Só o logótipo")],
                ]}
              />
              {prefs.brand === "logo" && !data.workshop.logo_url && (
                <p className="mt-1 text-xs text-warn">
                  {t("A oficina ainda não tem logótipo: aparece o nome.")}{" "}
                  <Link to="/personalizar" className="font-medium text-brand hover:underline">
                    {t("Carregar logótipo")}
                  </Link>
                </p>
              )}
            </div>
            {!square && (
              <div>
                <span className="label">{t("Desenho da etiqueta")}</span>
                <Choice
                  value={prefs.layout || "auto"}
                  onChange={(layout) => setPrefs({ layout })}
                  options={[
                    ["auto", isVertical(size) ? t("Automático (vertical)") : t("Automático (horizontal)")],
                    ["horizontal", t("Horizontal")],
                    ["vertical", t("Vertical")],
                  ]}
                />
                <p className="mt-1 text-xs text-subtle">
                  {rotate
                    ? t("A etiqueta é desenhada em {design} e sai rodada 90° no rolo de {size}. Depois de colada, fica na orientação escolhida.", {
                        design: design.name,
                        size: size.name,
                      })
                    : t("Escolha o tamanho tal como a etiqueta está na impressora. Para ficar na outra orientação, escolha aqui Horizontal ou Vertical: a impressora roda o desenho.")}
                </p>
              </div>
            )}
            <div>
              <span className="label">{t("Cópias por veículo")}</span>
              <input
                className="input w-24"
                type="number"
                min={1}
                max={20}
                value={prefs.copies}
                onChange={(e) => setPrefs({ copies: parseInt(e.target.value, 10) || 1 })}
              />
            </div>
          </div>
          <p className="flex gap-2 rounded-xl bg-info/10 p-3 text-xs text-info lg:col-span-2">
            <Info size={16} className="shrink-0" />
            {prefs.paper === "roll"
              ? t("Na janela de impressão escolha a impressora de etiquetas, papel {w} × {h} mm, margens \"Nenhuma\", escala 100% e desative \"Cabeçalhos e rodapés\".", { w: size.w, h: size.h })
              : t("Na janela de impressão escolha papel A4, escala 100% e desative \"Cabeçalhos e rodapés\". Use folhas de autocolantes para exterior/vidro.")}
            {prefs.mode === "mono" && ` ${t("As impressoras térmicas só imprimem a preto: este modo evita fundos escuros.")}`}
          </p>
        </section>

        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-subtle" size={18} />
            <input className="input pl-10" placeholder={t("Pesquisar")} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <button
            type="button"
            onClick={print}
            disabled={toPrint.length === 0 || printing?.busy}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand disabled:opacity-50"
          >
            {printing?.busy ? <Loader2 size={16} className="animate-spin" /> : <Printer size={16} />}{" "}
            {toPrint.length ? tn(toPrint.length, "Imprimir {n} etiqueta", "Imprimir {n} etiquetas") : t("Imprimir etiquetas")}
          </button>
          <button
            type="button"
            onClick={makeImages}
            disabled={chosen.length === 0 || printing?.busy}
            className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-50 ${
              mobile ? "order-first bg-brand text-on-brand sm:order-none" : "border border-line bg-ink/5 text-ink-2 hover:bg-ink/10"
            }`}
          >
            <ImageDown size={16} /> {t("Imagem para a app da impressora")}
          </button>
        </div>
        {mobile && (
          <p className="flex gap-2 rounded-xl bg-info/10 p-3 text-xs text-info">
            <Smartphone size={16} className="shrink-0" />
            {t("No telemóvel, o browser só imprime em impressoras Wi-Fi/AirPrint. Impressoras de etiquetas Bluetooth (Niimbot, Phomemo, ...) imprimem pela app da marca: toque em \"Imagem para a app da impressora\", guarde a imagem e abra-a nessa app.")}
          </p>
        )}
        {images && (
          <div className="card space-y-3 p-4">
            <div className="flex items-start gap-2">
              <p className="flex-1 text-sm font-semibold text-ink">
                {tn(images.length, "Imagem pronta ({size})", "{n} imagens prontas ({size})", { size: size.name })}
              </p>
              <button type="button" onClick={() => setImages(null)} className="rounded-lg p-1 text-muted hover:bg-ink/10" aria-label={t("Fechar")}>
                <X size={16} />
              </button>
            </div>
            <div className="flex flex-wrap gap-3">
              {images.map((im) => (
                <a key={im.url} href={im.url} download={im.file.name} className="block rounded-lg border border-line bg-white p-1" title={im.file.name}>
                  <img src={im.url} alt={im.file.name} style={{ width: `${size.w}mm`, height: `${size.h}mm` }} />
                </a>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              {canShare && (
                <button
                  type="button"
                  onClick={shareImages}
                  className="inline-flex items-center gap-2 rounded-xl bg-brand px-4 py-2.5 text-sm font-semibold text-on-brand"
                >
                  <Share2 size={16} /> {t("Partilhar / Guardar imagem")}
                </button>
              )}
              {images.map((im) => (
                <a
                  key={im.url}
                  href={im.url}
                  download={im.file.name}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line px-3 py-2 text-xs font-semibold text-ink-2 hover:bg-ink/5"
                >
                  <Download size={14} /> {im.file.name}
                </a>
              ))}
            </div>
            <ol className="list-decimal space-y-1 pl-5 text-xs text-muted">
              <li>{t("Guarde a imagem (\"Guardar imagem\" ou nos Ficheiros) ou envie-a diretamente para a app da impressora.")}</li>
              <li>{t("Na app da impressora (p.ex. NIIMBOT), crie uma etiqueta de {size}, insira a imagem e estique-a até ocupar a etiqueta toda.", { size: size.name })}</li>
              <li>{t("Imprima. A imagem já tem o tamanho exato e, se escolheu o desenho na outra orientação, já vem rodada.")}</li>
            </ol>
          </div>
        )}
        <p className="-mt-2 text-xs text-muted">
          {direct ? (
            <>
              {t("Envio direto para {printer}, sem janela de impressão.", { printer: printPrefs.printer })}
            </>
          ) : (
            <>
              {t("Abre a janela de impressão do browser.")}{" "}
              {prefs.paper === "roll" && (
                <Link to="/personalizar#impressao" className="font-medium text-brand hover:underline">
                  {t("Ligar a impressão direta")}
                </Link>
              )}
            </>
          )}
        </p>
        {printing?.ok && (
          <p className="flex items-center gap-2 rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">
            <Check size={16} /> {printing.ok}
          </p>
        )}
        {printing?.error && (
          <div className="flex flex-wrap items-center gap-2 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            <AlertTriangle size={16} /> <span className="flex-1">{printing.error}</span>
            <button type="button" onClick={() => window.print()} className="font-semibold underline">
              {t("Usar a janela de impressão")}
            </button>
          </div>
        )}

        <div className="card divide-y divide-line">
          {list.map((v) => (
            <label key={v.id} className="flex cursor-pointer items-center gap-3 px-4 py-2.5 hover:bg-ink/[0.03]">
              <input type="checkbox" checked={selected.has(v.id)} onChange={() => toggle(v.id)} className="accent-[var(--brand)]" />
              <Plate className="text-ink">{v.plate}</Plate>
              <span className="flex-1 truncate text-sm text-muted">
                {vehicleName(v)} · {clientOf(v)?.name || "—"}
              </span>
              <button
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  download(v);
                }}
                className="rounded-lg p-1.5 text-muted hover:bg-ink/10"
                title={t("Descarregar QR (PNG)")}
              >
                <Download size={16} />
              </button>
            </label>
          ))}
        </div>

        {chosen.length > 0 && (
          <div>
            <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">{t("Pré-visualização (tamanho real)")}</h2>
            {rotate && (
              <p className="mb-2 flex items-center gap-1.5 text-xs text-muted">
                <RotateCw size={14} /> {t("Assim fica depois de colada. Na impressora sai rodada 90° (à direita).")}
              </p>
            )}
            <div className="flex flex-wrap items-start gap-4 overflow-x-auto rounded-2xl bg-[#e2e8f0] p-4">
              {chosen.map((v) => (
                <Label key={v.id} vehicle={v} workshop={data.workshop} status={statuses[v.id]} size={design} mode={prefs.mode} brand={prefs.brand} />
              ))}
              {rotate && chosen[0] && (
                <div className="ml-auto flex flex-col items-center gap-1 opacity-80">
                  <PrintedLabel vehicle={chosen[0]} workshop={data.workshop} status={statuses[chosen[0].id]} size={size} layout={prefs.layout} mode={prefs.mode} brand={prefs.brand} />
                  <span className="text-[11px] text-slate-600">{t("Na impressora ({size})", { size: size.name })}</span>
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Só aparece na impressão */}
      <div className="print-sheet hidden print:block">
        {toPrint.map(({ v, key }) => (
          <PrintedLabel key={key} vehicle={v} workshop={data.workshop} status={statuses[v.id]} size={size} layout={prefs.layout} mode={prefs.mode} brand={prefs.brand} />
        ))}
      </div>

      {/* Etiquetas fora do ecrã, convertidas em imagem para a impressão direta e para as imagens (uma por veículo). */}
      {chosen.length > 0 && (
        <div ref={directRef} aria-hidden="true" className="print:hidden" style={{ position: "fixed", left: -10000, top: 0 }}>
          {chosen.map((v) => (
            <div key={v.id} style={{ marginBottom: 8 }}>
              <Label vehicle={v} workshop={data.workshop} status={statuses[v.id]} size={design} mode={prefs.mode} brand={prefs.brand} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
