import { useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp, Eye, Rocket } from "lucide-react";
import { useStore } from "../lib/store.js";
import { navigate } from "../lib/router.js";
import { TRIAL_DAYS } from "../config/plans.js";
import { GoLink } from "./Brand.jsx";
import { t } from "../lib/i18n.js";

const KEY = "carmaintrack-demo-guide";

/** Botão de destaque para subscrever (barra da demo e aviso de "só para ver"). */
export function SubscribeButton({ large = false }) {
  return (
    <GoLink
      to="/#precos"
      className={`cta-pulse group inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-brand to-accent font-bold whitespace-nowrap text-on-brand shadow-lg shadow-brand/30 transition hover:scale-[1.03] hover:brightness-110 ${
        large ? "px-5 py-3 text-base" : "px-4 py-2 text-sm"
      }`}
    >
      <Rocket size={16} className="transition group-hover:-translate-y-0.5" />
      {t("Subscrever")}
      {TRIAL_DAYS > 0 && (
        <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[11px] font-semibold">
          {t("{n} dias grátis", { n: TRIAL_DAYS })}
        </span>
      )}
    </GoLink>
  );
}

/** Barra da demonstração: explica o que é e propõe um percurso curto. */
export default function DemoGuide() {
  const { data, openService } = useStore();
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== "closed";
    } catch {
      return true;
    }
  });
  const toggle = () => {
    setOpen(!open);
    try {
      localStorage.setItem(KEY, open ? "closed" : "open");
    } catch {
      /* ignora */
    }
  };

  const v = data.vehicles.find((x) => x.id === "v1") || data.vehicles[0];
  const steps = [
    { label: t("Veja o painel e os alertas"), run: () => navigate("/") },
    v && { label: t("Abra a ficha do {plate}", { plate: v.plate }), run: () => navigate(`/veiculos/${v.id}`) },
    v && { label: t("Veja como se regista uma revisão"), run: () => (navigate(`/veiculos/${v.id}`), openService(v.id)) },
    v && { label: t("Imprima a etiqueta com QR"), run: () => navigate(`/cartoes?v=${v.id}`) },
    v && { label: t("Veja o que o cliente vê"), run: () => window.open(`/demo/v/${v.public_token}`, "_blank") },
  ].filter(Boolean);

  return (
    <div className="demo-guide no-print border-b border-brand/25 bg-gradient-to-r from-brand/15 via-accent/10 to-transparent">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 text-sm">
        <GoLink
          to="/"
          className="flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1.5 text-xs font-semibold text-ink-2 hover:border-brand/50 hover:text-ink"
        >
          <ArrowLeft size={14} /> {t("Página inicial")}
        </GoLink>
        <p className="flex items-center gap-2 font-semibold text-brand">
          <Eye size={16} /> {t("Demonstração")}
          <span className="hidden font-normal text-muted lg:inline">· {t("dados de exemplo, só para ver")}</span>
        </p>
        <div className="ml-auto flex items-center gap-2">
          <SubscribeButton />
          <button onClick={toggle} className="rounded-lg p-1 text-muted hover:bg-ink/10" aria-label={t("Mostrar/esconder guia")}>
            {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </button>
        </div>
        {open && (
          <ol className="flex w-full gap-2 overflow-x-auto pb-1">
            {steps.map((s, i) => (
              <li key={s.label} className="shrink-0">
                <button
                  onClick={s.run}
                  className="flex items-center gap-2 rounded-full border border-line bg-surface py-1 pr-3 pl-1 text-xs text-ink hover:border-brand/50"
                >
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand text-[11px] font-bold text-on-brand">
                    {i + 1}
                  </span>
                  {s.label}
                </button>
              </li>
            ))}
          </ol>
        )}
      </div>
    </div>
  );
}
