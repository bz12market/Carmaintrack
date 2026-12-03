// Funções puras sobre os dados (sem browser nem traduções): usadas pela app
// (através de util.js) e pelo servidor (api/cron.js).

export const todayISO = () => new Date().toISOString().slice(0, 10);

/** Dias de hoje até `iso` (negativo se já passou). */
export function daysUntil(iso) {
  if (!iso) return null;
  const a = new Date(`${todayISO()}T12:00:00`);
  const b = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Math.round((b - a) / 86400000);
}

export function sortServices(services) {
  return [...services].sort(
    (a, b) =>
      (b.date || "").localeCompare(a.date || "") ||
      (b.km ?? 0) - (a.km ?? 0) ||
      (b.created_at || "").localeCompare(a.created_at || "")
  );
}

/**
 * Estado da próxima revisão de um veículo, com base no último serviço.
 * Vence pelo que chegar primeiro: quilómetros ou data.
 */
export function vehicleStatus(vehicle, services, workshop) {
  const own = sortServices(services.filter((s) => s.vehicle_id === vehicle.id));
  const last = own[0];
  const nextKm = last?.next_km ?? null;
  const nextDate = last?.next_date ?? null;
  const kmLeft = nextKm != null ? nextKm - (vehicle.current_km || 0) : null;
  const daysLeft = daysUntil(nextDate);

  let status = "none";
  if (nextKm != null || nextDate) {
    const warnKm = workshop?.warn_km ?? 3000;
    const warnDays = workshop?.warn_days ?? 30;
    if ((kmLeft != null && kmLeft <= 0) || (daysLeft != null && daysLeft < 0)) status = "overdue";
    else if ((kmLeft != null && kmLeft <= warnKm) || (daysLeft != null && daysLeft <= warnDays)) status = "soon";
    else status = "ok";
  }
  return { status, last, count: own.length, services: own, nextKm, nextDate, kmLeft, daysLeft };
}

/** Converte um número português/internacional para o formato do wa.me. */
export function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && /^[29]/.test(d)) d = `351${d}`;
  return d;
}
