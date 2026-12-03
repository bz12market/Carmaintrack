import { useState } from "react";
import { Car, CheckCircle2, Clock, AlertTriangle, Users, Bell, QrCode, Search, AlertCircle, MessageCircleOff } from "lucide-react";
import { useStore } from "../lib/store.js";
import { fmtDate, fmtKm, vehicleName } from "../lib/util.js";
import { Link, StatusBadge, VehiclePhoto, Plate, Button } from "../components/ui.jsx";
import { k, t, tn } from "../lib/i18n.js";

function Stat({ label, value, sub, icon: Icon, color }) {
  return (
    <div className="card p-4">
      <div className="flex items-start justify-between">
        <p className="text-xs font-semibold tracking-wide text-muted uppercase">{label}</p>
        <Icon size={20} style={{ color }} />
      </div>
      <p className="mt-2 text-4xl font-black" style={{ color }}>
        {value}
      </p>
      <p className="mt-1 text-xs text-subtle">{sub}</p>
    </div>
  );
}

export default function Dashboard() {
  const { data, statuses, clientOf, openRecord, openService } = useStore();
  const [q, setQ] = useState("");
  const all = Object.values(statuses);
  const count = (st) => all.filter((s) => s.status === st).length;
  const noPhone = data.vehicles.filter(
    (v) => v.reminders_enabled !== false && !clientOf(v)?.phone && ["soon", "overdue"].includes(statuses[v.id].status)
  ).length;

  const needle = q.trim().toLowerCase().replace(/-/g, "");
  const results = needle
    ? data.vehicles.filter((v) =>
        [v.plate.replace(/-/g, ""), v.make, v.model, clientOf(v)?.name, clientOf(v)?.phone]
          .filter(Boolean)
          .some((x) => String(x).toLowerCase().includes(needle))
      )
    : [];

  const recent = [...data.services]
    .sort((a, b) => (b.date || "").localeCompare(a.date || "") || (b.created_at || "").localeCompare(a.created_at || ""))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <section className="card relative overflow-hidden border-brand/30 bg-gradient-to-br from-brand/20 via-brand/5 to-transparent p-6">
        <p className="text-xs font-bold tracking-widest text-brand uppercase">{t("Operação da oficina")}</p>
        <h1 className="mt-1 text-2xl font-black text-ink sm:text-3xl">{t("Tudo o que importa, num só ecrã.")}</h1>
        <p className="mt-1 text-sm text-muted">{t("Entradas, revisões, datas de regresso e alertas.")}</p>
        <div className="relative mt-5">
          <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-subtle" size={18} />
          <input
            className="input !py-3 pl-10"
            placeholder={t("Procurar matrícula, cliente ou modelo…")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        {needle && (
          <div className="mt-2 space-y-1">
            {results.length === 0 && <p className="px-1 text-sm text-muted">{t("Nenhum veículo encontrado.")}</p>}
            {results.slice(0, 8).map((v) => (
              <Link
                key={v.id}
                to={`/veiculos/${v.id}`}
                className="flex items-center gap-3 rounded-xl bg-field px-3 py-2 hover:bg-ink/10"
              >
                <Plate className="text-ink">{v.plate}</Plate>
                <span className="flex-1 truncate text-sm text-muted">
                  {vehicleName(v)} · {clientOf(v)?.name || t("sem proprietário")}
                </span>
                <StatusBadge status={statuses[v.id].status} />
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label={t("Veículos")} value={data.vehicles.length} sub={t("registados")} icon={Car} color="var(--brand)" />
        <Stat label={t("Em dia")} value={count("ok")} sub={t("sem pendências")} icon={CheckCircle2} color="var(--c-ok)" />
        <Stat
          label={t("A vencer")}
          value={count("soon")}
          sub={t("menos de {km} ou {days} dias", { km: fmtKm(data.workshop.warn_km), days: data.workshop.warn_days })}
          icon={Clock}
          color="var(--c-warn)"
        />
        <Stat label={t("Atrasados")} value={count("overdue")} sub={t("precisam de atenção")} icon={AlertTriangle} color="var(--c-danger)" />
      </section>

      <section className="space-y-2">
        {count("overdue") > 0 && (
          <Link
            to="/lembretes"
            className="flex items-center gap-3 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle size={18} />{" "}
            {tn(count("overdue"), "{n} veículo passou a quilometragem ou a data da revisão.", "{n} veículos passaram a quilometragem ou a data da revisão.")}
            <span className="ml-auto underline">{t("Ver lembretes →")}</span>
          </Link>
        )}
        {count("soon") > 0 && (
          <Link
            to="/lembretes"
            className="flex items-center gap-3 rounded-xl border border-warn/30 bg-warn/10 px-4 py-3 text-sm text-warn"
          >
            <Clock size={18} /> {tn(count("soon"), "{n} veículo dentro do prazo de aviso.", "{n} veículos dentro do prazo de aviso.")}
            <span className="ml-auto underline">{t("Ver →")}</span>
          </Link>
        )}
        {noPhone > 0 && (
          <div className="flex items-center gap-3 rounded-xl border border-info/30 bg-info/10 px-4 py-3 text-sm text-info">
            <MessageCircleOff size={18} />{" "}
            {tn(noPhone, "{n} veículo a precisar de lembrete, mas sem número de WhatsApp registado.", "{n} veículos a precisar de lembrete, mas sem número de WhatsApp registado.")}
          </div>
        )}
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["/clientes", k("Clientes"), Users],
          ["/veiculos", k("Veículos"), Car],
          ["/lembretes", k("Lembretes"), Bell],
          ["/cartoes", k("Etiquetas e QR"), QrCode],
        ].map(([to, label, Icon]) => (
          <Link key={to} to={to} className="card flex items-center gap-3 px-4 py-3 text-sm font-medium text-ink hover:border-brand/40">
            <Icon size={18} className="text-brand" /> {t(label)}
          </Link>
        ))}
      </section>

      <section>
        <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">{t("Últimos serviços")}</h2>
        {recent.length === 0 ? (
          <div className="card flex flex-col items-center gap-3 p-8 text-center">
            <p className="font-semibold text-ink">{t("Ainda não há serviços registados.")}</p>
            <p className="text-sm text-muted">{t("Comece por registar um cliente e o respetivo veículo.")}</p>
            <div className="flex gap-2">
              <Button onClick={() => openRecord()}>{t("Novo registo")}</Button>
              {data.vehicles.length > 0 && (
                <Button variant="ghost" onClick={() => openService()}>
                  {t("Registar revisão")}
                </Button>
              )}
            </div>
          </div>
        ) : (
          <div className="card divide-y divide-line">
            {recent.map((s) => {
              const v = data.vehicles.find((x) => x.id === s.vehicle_id);
              if (!v) return null;
              return (
                <Link key={s.id} to={`/veiculos/${v.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-ink/[0.03]">
                  <VehiclePhoto vehicle={v} className="h-10 w-14 shrink-0 rounded-lg" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm">
                      <Plate className="text-ink">{v.plate}</Plate>
                      <span className="text-muted"> · {t(s.title)}</span>
                    </p>
                    <p className="truncate text-xs text-subtle">
                      {fmtDate(s.date)} · {fmtKm(s.km)} {s.oil ? `· ${s.oil}` : ""}
                    </p>
                  </div>
                  <StatusBadge status={statuses[v.id].status} className="hidden sm:inline-flex" />
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
