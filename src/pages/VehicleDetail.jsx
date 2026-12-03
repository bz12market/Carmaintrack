import { useState } from "react";
import {
  ArrowLeft,
  Wrench,
  MessageCircle,
  ExternalLink,
  Copy,
  Pencil,
  Trash2,
  Phone,
  Check,
  Printer,
  X,
} from "lucide-react";
import { useStore } from "../lib/store.js";
import { navigate, href } from "../lib/router.js";
import { filterIcon, filterList, filterNames, fmtDate, fmtKm, portalUrl, reminderText, shareText, vehicleName, waLink } from "../lib/util.js";
import { Button, Field, Link, Modal, Plate, StatusBadge, VehiclePhoto, Empty } from "../components/ui.jsx";
import History from "../components/History.jsx";
import VehiclePhotos from "../components/VehiclePhotos.jsx";
import PartIcon from "../components/PartIcons.jsx";
import { t, tn } from "../lib/i18n.js";

/** Mosaico com ícone ilustrado (quilometragem, óleo, filtros, ...). */
function Stat({ icon, label, value, sub, onClick, accent }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag
      onClick={onClick}
      className={`card flex min-w-0 items-center gap-3 p-3 text-left ${onClick ? "transition hover:border-brand/60" : ""}`}
    >
      <PartIcon name={icon} size={44} />
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wider text-subtle uppercase">{label}</p>
        <p className={`font-bold leading-tight ${accent ? "text-brand" : "text-ink"}`}>{value}</p>
        {sub && <p className="truncate text-xs text-subtle">{sub}</p>}
      </div>
    </Tag>
  );
}

function KmForm({ vehicle, onClose }) {
  const { save, demoGuard } = useStore();
  const [km, setKm] = useState(vehicle.current_km || "");
  async function submit(e) {
    e.preventDefault();
    if (demoGuard()) return;
    await save("vehicles", { ...vehicle, current_km: parseInt(String(km).replace(/\D/g, ""), 10) || 0 });
    onClose();
  }
  return (
    <Modal title={t("Atualizar quilometragem")} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label={t("Quilometragem atual")}>
          <input className="input" inputMode="numeric" autoFocus value={km} onChange={(e) => setKm(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("Cancelar")}
          </Button>
          <Button type="submit">{t("Guardar")}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function VehicleDetail({ id }) {
  const { data, statuses, clientOf, openRecord, openService, remove, demoGuard } = useStore();
  const [modal, setModal] = useState(null);
  const [copied, setCopied] = useState(false);
  const [labelHint, setLabelHint] = useState(() => new URLSearchParams(window.location.search).get("etiqueta") === "1");
  const v = data.vehicles.find((x) => x.id === id);

  if (!v)
    return (
      <Empty title={t("Veículo não encontrado")}>
        <Link to="/veiculos" className="text-brand underline">
          {t("Voltar à lista")}
        </Link>
      </Empty>
    );

  const st = statuses[v.id];
  const c = clientOf(v);
  const url = portalUrl(v.public_token);
  const needsReminder = st.status === "overdue" || st.status === "soon";

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      prompt(t("Copie o link:"), url);
    }
  }

  async function del() {
    if (demoGuard()) return;
    if (!confirm(t("Eliminar o veículo {plate} e todo o seu histórico? Esta ação não pode ser desfeita.", { plate: v.plate }))) return;
    await remove("vehicles", v.id);
    navigate("/veiculos");
  }

  return (
    <div className="space-y-6">
      {labelHint && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ok/30 bg-ok/10 p-4">
          <Check className="text-ok" size={20} />
          <p className="flex-1 text-sm text-ok">
            {t("Serviço guardado. Imprima a etiqueta com a próxima revisão e cole-a no para-brisas antes de entregar o carro.")}
          </p>
          <Button onClick={() => navigate(`/cartoes?v=${v.id}&imprimir=1`)}>
            <Printer size={16} /> {t("Imprimir etiqueta")}
          </Button>
          <button
            onClick={() => {
              window.history.replaceState({}, "", href(`/veiculos/${v.id}`));
              setLabelHint(false);
            }}
            className="rounded-lg p-1.5 text-ok/70 hover:bg-ink/10"
            aria-label={t("Fechar")}
          >
            <X size={18} />
          </button>
        </div>
      )}
      <Link to="/veiculos" className="inline-flex items-center gap-1.5 text-sm text-muted hover:text-ink">
        <ArrowLeft size={16} /> {t("Veículos")}
      </Link>

      <section className="card overflow-hidden">
        <div className="relative">
          <VehiclePhoto vehicle={v} className="h-48 w-full sm:h-60" />
          <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/30 to-transparent" />
          <div className="absolute bottom-4 left-4">
            <Plate className="text-3xl text-white sm:text-4xl">{v.plate}</Plate>
            <p className="text-white/85">{vehicleName(v)}</p>
          </div>
          <StatusBadge status={st.status} className="absolute top-3 right-3 !bg-black/60" />
        </div>
        <div className="p-4">
          <div>
            <p className="label">{t("Proprietário")}</p>
            {c ? (
              <Link to={`/clientes/${c.id}`} className="group block text-left">
                <p className="font-semibold text-ink group-hover:underline">{c.name}</p>
                <p className="text-sm text-muted">{c.phone || t("sem telemóvel")}</p>
              </Link>
            ) : (
              <button onClick={() => openRecord(v)} className="text-sm text-brand underline">
                {t("Associar proprietário")}
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line p-4">
          <Button onClick={() => openService(v.id)}>
            <Wrench size={16} /> {t("Registar revisão")}
          </Button>
          <Button
            variant="whatsapp"
            href={waLink(c?.phone, needsReminder ? reminderText(v, st, data.workshop, c?.name) : shareText(v, data.workshop, c?.name))}
          >
            <MessageCircle size={16} /> {needsReminder ? t("Enviar lembrete") : t("Enviar histórico")}
          </Button>
          <Button variant="ghost" href={url}>
            <ExternalLink size={16} /> {t("Ver portal do cliente")}
          </Button>
          <Button variant="ghost" onClick={copy}>
            {copied ? <Check size={16} /> : <Copy size={16} />} {copied ? t("Copiado") : t("Copiar link")}
          </Button>
          <Button variant="ghost" onClick={() => navigate(`/cartoes?v=${v.id}&imprimir=1`)}>
            <Printer size={16} /> {t("Imprimir etiqueta")}
          </Button>
          {c?.phone && (
            <Button variant="ghost" href={`tel:${c.phone.replace(/\s/g, "")}`}>
              <Phone size={16} /> {t("Ligar")}
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="ghost" onClick={() => openRecord(v)}>
            <Pencil size={16} /> {t("Editar")}
          </Button>
          <Button variant="danger" onClick={del}>
            <Trash2 size={16} />
          </Button>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 lg:grid-cols-4">
        <Stat icon="gauge" label={t("Quilometragem atual")} value={fmtKm(v.current_km)} sub={t("Toque para atualizar")} onClick={() => setModal({ type: "km" })} />
        <Stat icon="history" label={t("Última revisão")} value={st.last ? fmtDate(st.last.date) : "—"} sub={t(st.last?.title)} />
        <Stat
          icon="calendar"
          label={t("Próxima revisão")}
          accent
          value={[st.nextKm != null && fmtKm(st.nextKm), st.nextDate && fmtDate(st.nextDate)].filter(Boolean).join(" · ") || "—"}
          sub={
            st.status !== "none"
              ? [
                  st.kmLeft != null && (st.kmLeft >= 0 ? t("faltam {km}", { km: fmtKm(st.kmLeft) }) : t("passou {km}", { km: fmtKm(-st.kmLeft) })),
                  st.daysLeft != null &&
                    (st.daysLeft >= 0 ? tn(st.daysLeft, "falta {n} dia", "faltam {n} dias") : tn(-st.daysLeft, "há {n} dia", "há {n} dias")),
                ]
                  .filter(Boolean)
                  .join(" · ")
              : null
          }
        />
        <Stat icon="oil" label={t("Último óleo")} value={st.last?.oil || "—"} />
        <Stat
          icon={st.last?.filters?.length ? filterIcon(filterNames(st.last.filters)[0]) : "oilFilter"}
          label={t("Filtros")}
          value={st.last?.filters?.length ? filterList(st.last.filters) : "—"}
        />
        <Stat icon="inspection" label={t("Serviços adicionais")} value={st.last?.extras?.length ? t("{n} na última visita", { n: st.last.extras.length }) : "—"} />
        <Stat icon="service" label={t("Histórico")} value={tn(st.count, "{n} registo", "{n} registos")} onClick={() => document.getElementById("historico")?.scrollIntoView({ behavior: "smooth" })} />
        <Stat icon="camera" label={t("Fotografias")} value={t("Ver e tirar fotos")} onClick={() => document.getElementById("fotos")?.scrollIntoView({ behavior: "smooth" })} />
      </section>

      <VehiclePhotos key={v.id} vehicle={v} />

      <section id="historico" className="scroll-mt-20">
        <h2 className="mb-3 text-sm font-bold tracking-wide text-muted uppercase">
          {t("Histórico de revisões")} · {tn(st.count, "{n} registo", "{n} registos")}
        </h2>
        {st.count === 0 ? (
          <Empty icon={Wrench} title={t("Sem serviços registados")}>
            <Button className="mt-3" onClick={() => openService(v.id)}>
              {t("Registar o primeiro serviço")}
            </Button>
          </Empty>
        ) : (
          <History
            services={st.services}
            onEdit={(s) => openService(v.id, s)}
            onDelete={async (s) => {
              if (demoGuard()) return;
              if (confirm(t("Eliminar o serviço de {date}?", { date: fmtDate(s.date) }))) await remove("services", s.id);
            }}
          />
        )}
      </section>

      {modal?.type === "km" && <KmForm vehicle={v} onClose={() => setModal(null)} />}
    </div>
  );
}
