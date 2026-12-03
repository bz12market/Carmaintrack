import { useState } from "react";
import { Search, Car, Plus } from "lucide-react";
import { useStore } from "../lib/store.js";
import { fmtKm, vehicleName } from "../lib/util.js";
import { Link, StatusBadge, VehiclePhoto, Plate, Empty, Button } from "../components/ui.jsx";
import { k, t, tn } from "../lib/i18n.js";

const FILTERS = [
  ["all", k("Todos")],
  ["overdue", k("Atrasados")],
  ["soon", k("A vencer")],
  ["ok", k("Em dia")],
  ["none", k("Sem revisão")],
];

export default function Vehicles() {
  const { data, statuses, clientOf, openRecord } = useStore();
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState("all");

  const needle = q.trim().toLowerCase().replace(/-/g, "");
  const list = data.vehicles
    .filter((v) => filter === "all" || statuses[v.id].status === filter)
    .filter(
      (v) =>
        !needle ||
        [v.plate.replace(/-/g, ""), v.make, v.model, clientOf(v)?.name, clientOf(v)?.phone]
          .filter(Boolean)
          .some((x) => String(x).toLowerCase().includes(needle))
    )
    .sort((a, b) => a.plate.localeCompare(b.plate));

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="absolute top-1/2 left-3 -translate-y-1/2 text-subtle" size={18} />
          <input className="input pl-10" placeholder={t("Pesquisar")} value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Button onClick={() => openRecord()}>
          <Plus size={16} /> {t("Novo veículo")}
        </Button>
      </div>
      <div className="flex gap-1.5 overflow-x-auto">
        {FILTERS.map(([id, l]) => (
          <button
            key={id}
            onClick={() => setFilter(id)}
            className={`shrink-0 rounded-full px-3 py-2 text-xs font-semibold ${
              filter === id ? "bg-brand text-on-brand" : "bg-ink/5 text-muted"
            }`}
          >
            {t(l)}
          </button>
        ))}
      </div>

      {data.vehicles.length === 0 ? (
        <Empty icon={Car} title={t("Ainda não há veículos")}>
          <Button className="mt-3" onClick={() => openRecord()}>
            {t("Novo veículo")}
          </Button>
        </Empty>
      ) : list.length === 0 ? (
        <Empty icon={Search} title={t("Nenhum resultado")} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {list.map((v) => {
            const st = statuses[v.id];
            const c = clientOf(v);
            return (
              <Link key={v.id} to={`/veiculos/${v.id}`} className="card overflow-hidden transition hover:border-brand/40">
                <div className="relative">
                  <VehiclePhoto vehicle={v} className="h-28 w-full" />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 to-transparent" />
                  <Plate className="absolute bottom-2 left-3 text-xl text-white">{v.plate}</Plate>
                  <StatusBadge status={st.status} className="absolute top-2 right-2 !bg-black/60" />
                </div>
                <div className="space-y-1 p-3 text-sm">
                  <p className="truncate font-medium text-ink">{vehicleName(v) || "—"}</p>
                  <p className="truncate text-muted">{c?.name || t("Sem proprietário")}</p>
                  <p className="flex justify-between text-xs text-subtle">
                    <span>{fmtKm(v.current_km)}</span>
                    <span>{tn(st.count, "{n} serviço", "{n} serviços")}</span>
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
