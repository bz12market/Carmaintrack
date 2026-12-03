import { useState } from "react";
import { Loader2, Mail, MessageSquareText, RefreshCw, Sparkles } from "lucide-react";
import { useStore } from "../lib/store.js";
import { api } from "../lib/db.js";
import { ADDON } from "../config/plans.js";
import { Button } from "./ui.jsx";
import { LANGUAGES, formatMoney, t } from "../lib/i18n.js";
import { fmtDate } from "../lib/util.js";

const ACTIVE = ["active", "trialing", "past_due"];

function Toggle({ checked, onChange, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? "bg-brand" : "bg-ink/20"}`}
    >
      <span className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition ${checked ? "translate-x-5" : ""}`} />
    </button>
  );
}

/**
 * Personalizar → lembretes automáticos por SMS (extra pago, api/addon.js e
 * api/cron.js) e o resumo semanal por email. Grava logo ao mudar.
 */
export default function AutoReminders() {
  const { data, save, subscription, demoGuard, refresh } = useStore();
  const w = data.workshop;
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const addonOn = ACTIVE.includes(subscription?.addon_status);
  const isOwner = subscription?.is_owner !== false;
  const justPaid = new URLSearchParams(window.location.search).get("extra") === "ok";

  async function update(field, value) {
    setBusy(field);
    setMsg("");
    try {
      await save("workshops", { ...w, [field]: value });
    } catch (e) {
      if (!e.demo) setMsg(e.message || String(e));
    }
    setBusy("");
  }

  async function activate() {
    if (demoGuard()) return;
    setBusy("addon");
    setMsg("");
    try {
      const { url } = await api("addon");
      window.location.href = url;
    } catch (e) {
      setMsg(e.message);
      setBusy("");
    }
  }

  // SMS gastas este mês (cada SMS longa conta como várias partes).
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const month = monthStart.toISOString().slice(0, 7);
  const used = (data.reminders || [])
    .filter((r) => r.channel === "sms" && r.status === "sent" && String(r.created_at).slice(0, 7) === month)
    .reduce((n, r) => n + (r.segments || 1), 0);

  return (
    <>
      <section id="lembretes" className="card scroll-mt-20 space-y-4 p-5">
        <div>
          <h2 className="flex flex-wrap items-center gap-2 font-bold text-ink">
            <MessageSquareText size={18} className="text-brand" /> {t("Lembretes automáticos por SMS")}
            <span className="rounded-full bg-accent/15 px-2 py-0.5 text-xs font-semibold text-accent">{t("Extra")}</span>
          </h2>
          <p className="text-sm text-muted">
            {t("Todas as manhãs, os clientes com a revisão a vencer ou atrasada recebem um SMS com o nome da oficina e o link do histórico. Cada cliente recebe um SMS quando a revisão está a chegar e outro se ficar atrasada. Sem ninguém ter de carregar em botões.")}
          </p>
        </div>

        {addonOn ? (
          <>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-line p-3">
              <div>
                <p className="text-sm font-semibold text-ink">{t("Enviar SMS automaticamente")}</p>
                <p className="text-xs text-subtle">
                  {t("{used} de {max} SMS usados este mês", { used, max: ADDON.sms })}
                  {subscription?.addon_period_end && ` · ${t("Próxima renovação:")} ${fmtDate(subscription.addon_period_end)}`}
                </p>
              </div>
              <Toggle
                label={t("Enviar SMS automaticamente")}
                checked={!!w.auto_reminders}
                disabled={busy === "auto_reminders"}
                onChange={(v) => update("auto_reminders", v)}
              />
            </div>
            <label className="block">
              <span className="label">{t("Língua dos SMS")}</span>
              <select className="input" value={w.reminder_lang || "pt-PT"} onChange={(e) => update("reminder_lang", e.target.value)}>
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name}
                  </option>
                ))}
              </select>
            </label>
            <p className="text-xs text-subtle">
              {t("Os veículos com os lembretes desligados e os clientes sem telemóvel ficam de fora. Para deixar de pagar o extra, cancele-o em \"Gerir subscrição e faturas\".")}
            </p>
          </>
        ) : (
          <div className="space-y-3 rounded-xl bg-brand/5 p-4">
            <p className="flex items-baseline gap-1">
              <span className="text-2xl font-black text-ink">{formatMoney(ADDON.amount)}</span>
              <span className="text-sm text-muted">{t("/mês")} {t("+ IVA")}</span>
            </p>
            <p className="text-sm text-muted">{t("Inclui {n} SMS por mês. Cancele quando quiser.", { n: ADDON.sms })}</p>
            {justPaid && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-ok">
                {t("Pagamento recebido. A ativação demora alguns segundos.")}
                <button type="button" onClick={refresh} className="inline-flex items-center gap-1 underline">
                  <RefreshCw size={13} /> {t("Verificar de novo")}
                </button>
              </p>
            )}
            {isOwner ? (
              <Button onClick={activate} disabled={busy === "addon"}>
                {busy === "addon" ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} {t("Ativar lembretes automáticos")}
              </Button>
            ) : (
              <p className="text-xs text-subtle">{t("Só o dono da oficina pode ativar extras.")}</p>
            )}
          </div>
        )}
        {msg && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{msg}</p>}
      </section>

      <section id="resumo" className="card scroll-mt-20 p-5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-bold text-ink">
              <Mail size={18} className="text-brand" /> {t("Resumo semanal por email")}
            </h2>
            <p className="text-sm text-muted">
              {t("À segunda-feira de manhã, o dono da oficina recebe um email com os lembretes de revisão por enviar (só quando há algum).")}
            </p>
          </div>
          <Toggle
            label={t("Resumo semanal por email")}
            checked={w.weekly_digest !== false}
            disabled={busy === "weekly_digest"}
            onChange={(v) => update("weekly_digest", v)}
          />
        </div>
      </section>
    </>
  );
}
