import { useEffect, useState } from "react";
import { BellOff, MessageCircle, MessageSquareText, Phone, CheckCircle2, AlertTriangle } from "lucide-react";
import { useStore } from "../lib/store.js";
import { isDemo } from "../lib/db.js";
import { fmtDate, fmtKm, reminderText, vehicleName, waLink } from "../lib/util.js";
import { Button, Empty, Link, Plate, StatusBadge, VehiclePhoto } from "../components/ui.jsx";
import { t, tn } from "../lib/i18n.js";

// Antes os envios ficavam só neste browser; passam para a base de dados (reminder_log).
const OLD_SENT_KEY = "carmaintrack-reminders-sent";

export default function Reminders() {
  const { data, statuses, clientOf, logReminder, subscription } = useStore();
  const autoOn = data.workshop.auto_reminders && ["active", "trialing", "past_due"].includes(subscription?.addon_status);
  const [tab, setTab] = useState("pending");
  const reminders = data.reminders || [];

  const due = data.vehicles
    .filter((v) => v.reminders_enabled !== false && ["overdue", "soon"].includes(statuses[v.id].status))
    .sort((a, b) => {
      const sa = statuses[a.id];
      const sb = statuses[b.id];
      if (sa.status !== sb.status) return sa.status === "overdue" ? -1 : 1;
      return (sa.daysLeft ?? 9e9) - (sb.daysLeft ?? 9e9) || (sa.kmLeft ?? 9e9) - (sb.kmLeft ?? 9e9);
    });

  // Lembretes da revisão atual com o mesmo estado ("a vencer" ou "atrasado"):
  // quando passa a atrasado, volta a aparecer por enviar.
  const logsOf = (v, status) => {
    const st = statuses[v.id];
    return reminders.filter((r) => r.vehicle_id === v.id && r.service_id === (st.last?.id ?? null) && r.kind === st.status && r.status === status);
  };
  const lastSent = (v) => logsOf(v, "sent").at(-1);
  const list = due.filter((v) => (tab === "pending" ? !lastSent(v) : !!lastSent(v)));
  const pendingCount = due.filter((v) => !lastSent(v)).length;

  // Passa os envios guardados neste browser (versões anteriores) para a base de dados.
  useEffect(() => {
    if (isDemo) return;
    let old;
    try {
      old = JSON.parse(localStorage.getItem(OLD_SENT_KEY));
    } catch {
      old = null;
    }
    if (!old) return;
    localStorage.removeItem(OLD_SENT_KEY);
    for (const key of Object.keys(old)) {
      const [vehicleId, serviceId] = key.split(":");
      const v = due.find((x) => x.id === vehicleId);
      if (v && String(statuses[v.id].last?.id) === serviceId && !lastSent(v)) logReminder(v, statuses[v.id]).catch(() => {});
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  function markSent(v) {
    logReminder(v, statuses[v.id]).catch((e) => console.warn(e));
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        {t("Veículos com a revisão atrasada ou a menos de {km} / {days} dias.", { km: fmtKm(data.workshop.warn_km), days: data.workshop.warn_days })}{" "}
        {t("O lembrete abre o WhatsApp com a mensagem já escrita e o link do histórico.")}
      </p>
      {autoOn ? (
        <p className="flex items-start gap-2 rounded-xl bg-ok/10 px-3 py-2 text-sm text-ok">
          <MessageSquareText size={16} className="mt-0.5 shrink-0" />
          {t("Lembretes automáticos ligados: todas as manhãs os clientes com telemóvel recebem um SMS. Aqui ficam os que ainda faltam.")}
        </p>
      ) : (
        <Link to="/personalizar#lembretes" className="flex items-start gap-2 rounded-xl bg-brand/10 px-3 py-2 text-sm text-brand hover:bg-brand/15">
          <MessageSquareText size={16} className="mt-0.5 shrink-0" />
          {t("Quer que os lembretes sigam sozinhos? Ative os lembretes automáticos por SMS.")}
        </Link>
      )}
      <div className="flex gap-1.5">
        {[
          ["pending", t("Por enviar ({n})", { n: pendingCount })],
          ["sent", t("Enviados ({n})", { n: due.length - pendingCount })],
        ].map(([id, l]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`rounded-full px-3 py-2 text-xs font-semibold ${tab === id ? "bg-brand text-on-brand" : "bg-ink/5 text-muted"}`}
          >
            {l}
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Empty icon={tab === "pending" ? CheckCircle2 : BellOff} title={tab === "pending" ? t("Tudo em dia!") : t("Nenhum lembrete enviado")}>
          {tab === "pending" && t("Não há lembretes por enviar neste momento.")}
        </Empty>
      ) : (
        <div className="space-y-3">
          {list.map((v) => {
            const st = statuses[v.id];
            const c = clientOf(v);
            const sent = lastSent(v);
            const failed = !sent && logsOf(v, "failed").at(-1);
            return (
              <div key={v.id} className="card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
                <Link to={`/veiculos/${v.id}`} className="flex min-w-0 flex-1 items-center gap-3">
                  <VehiclePhoto vehicle={v} className="h-14 w-20 shrink-0 rounded-lg" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Plate className="text-ink">{v.plate}</Plate>
                      <StatusBadge status={st.status} />
                    </div>
                    <p className="truncate text-sm text-muted">
                      {vehicleName(v)} · {c?.name || t("sem proprietário")}
                    </p>
                    <p className="text-xs text-subtle">
                      {t("Próxima: {next}", {
                        next: [st.nextKm != null && fmtKm(st.nextKm), st.nextDate && fmtDate(st.nextDate)].filter(Boolean).join(" · "),
                      })}
                      {" · "}
                      {t("atual {km}", { km: fmtKm(v.current_km) })}
                    </p>
                    {sent && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-ok">
                        {sent.channel === "sms" ? <MessageSquareText size={12} /> : <MessageCircle size={12} />}
                        {sent.channel === "sms"
                          ? t("SMS automático enviado a {date}", { date: fmtDate(sent.created_at) })
                          : t("WhatsApp enviado a {date}", { date: fmtDate(sent.created_at) })}
                      </p>
                    )}
                    {failed && (
                      <p className="mt-0.5 flex items-center gap-1 text-xs text-danger">
                        <AlertTriangle size={12} /> {t("O SMS automático não foi entregue ({date}). Envie pelo WhatsApp ou ligue.", { date: fmtDate(failed.created_at) })}
                      </p>
                    )}
                  </div>
                </Link>
                <div className="flex gap-2">
                  {c?.phone ? (
                    <>
                      <Button
                        variant="whatsapp"
                        href={waLink(c.phone, reminderText(v, st, data.workshop, c.name))}
                        onClick={() => markSent(v)}
                      >
                        <MessageCircle size={16} /> {t("Lembrete")}
                      </Button>
                      <Button variant="ghost" href={`tel:${c.phone.replace(/\s/g, "")}`} className="!px-3" aria-label={t("Ligar")}>
                        <Phone size={16} />
                      </Button>
                    </>
                  ) : (
                    <span className="rounded-xl bg-info/10 px-3 py-2 text-xs text-info">{t("Sem WhatsApp registado")}</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
