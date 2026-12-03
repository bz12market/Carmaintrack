import { getPortalPrefix } from "./router.js";
import { formatDate, formatNumber, k, t } from "./i18n.js";

export const FILTERS = [k("Filtro de óleo"), k("Filtro de ar"), k("Filtro de combustível"), k("Filtro de habitáculo"), k("Filtro de transmissão")];

// Ícone (src/components/PartIcons.jsx) e nome curto de cada filtro.
export const FILTER_INFO = {
  "Filtro de óleo": { icon: "oilFilter", short: k("Óleo") },
  "Filtro de ar": { icon: "airFilter", short: k("Ar") },
  "Filtro de combustível": { icon: "fuelFilter", short: k("Combustível") },
  "Filtro de habitáculo": { icon: "cabinFilter", short: k("Habitáculo") },
  "Filtro de transmissão": { icon: "gearbox", short: k("Transmissão") },
};
export const filterIcon = (f) => FILTER_INFO[f]?.icon || "oilFilter";
export const filterShort = (f) => t(FILTER_INFO[f]?.short || f.replace(/^Filtro de /i, ""));

// Serviços adicionais que se escolhem com um toque (o nome fica guardado em
// services.extras[].name; a nota é livre).
export const EXTRA_SERVICES = [
  { name: k("Travões"), icon: "brakes" },
  { name: k("Pneus"), icon: "tyres" },
  { name: k("Bateria"), icon: "battery" },
  { name: k("Suspensão"), icon: "suspension" },
  { name: k("Alinhamento e equilibragem"), icon: "alignment" },
  { name: k("Embraiagem"), icon: "clutch" },
  { name: k("Distribuição"), icon: "timing" },
  { name: k("Caixa de velocidades"), icon: "gearbox" },
  { name: k("Arrefecimento"), icon: "cooling" },
  { name: k("Velas / ignição"), icon: "sparkPlugs" },
  { name: k("Sistema elétrico"), icon: "electric" },
  { name: k("Ar condicionado"), icon: "ac" },
  { name: k("Diagnóstico"), icon: "diagnostic" },
  { name: k("Motor"), icon: "engine" },
  { name: k("Direção"), icon: "steering" },
  { name: k("Escape"), icon: "exhaust" },
  { name: k("Luzes"), icon: "lights" },
  { name: k("Limpa-vidros"), icon: "wipers" },
  { name: k("Chapa e pintura"), icon: "bodywork" },
  { name: k("Inspeção geral"), icon: "inspection" },
];

// Para serviços escritos à mão (ou antigos), escolhe o ícone pelo texto.
const ICON_WORDS = [
  // Palavras em português, espanhol, inglês, francês e alemão.
  [/trav|pastilh|disco|calço|freno|brake|frein|brems/i, "brakes"],
  [/alinh|equilib|geometr|convergên|align|parallél|spur|achsvermess/i, "alignment"],
  [/pneu|jante|furo|válvula|neumát|llanta|tyre|tire|reifen|felge/i, "tyres"],
  [/bateri|battery|batterie/i, "battery"],
  [/suspens|amortec|mola|casquilh|rótula|shock|amortiss|stoßdämpf|fahrwerk|federung/i, "suspension"],
  [/embraiag|embreag|embrague|volante bimassa|clutch|embrayage|kupplung/i, "clutch"],
  [/distribu|correia|corrente|timing|courroie|zahnriemen|steuerkette/i, "timing"],
  [/caixa|transmiss|diferencial|homocin|gearbox|caja de cambios|boîte|getriebe/i, "gearbox"],
  [/arrefec|arrefri|refriger|radiador|anticongel|termóstato|bomba de água|coolant|cooling|radiat|refroid|kühl/i, "cooling"],
  [/vela|bujía|bujia|igni|bobine|incandesc|spark|bougie|zünd/i, "sparkPlugs"],
  [/elétric|eletric|eléctric|alternador|motor de arranque|fusív|electric|électri|elektr|lichtmasch/i, "electric"],
  [/ar condicionado|aire acondicionado|\bac\b|\ba\/c\b|climatiz|clim|klima|gás/i, "ac"],
  [/diagn|scanner|avaria|centralina|eletrónic|electrónic|fehlerspeicher/i, "diagnostic"],
  [/direç|direcc|cremalheira|steering|direction|lenkung/i, "steering"],
  [/escape|catalis|panela|fap|dpf|egr|exhaust|échappement|auspuff/i, "exhaust"],
  [/luz|luces|luzes|lâmpada|farol|faróis|faro|ótica|light|bulb|phare|feux|licht|scheinwerf/i, "lights"],
  [/limpa|escova|limpiaparab|wiper|essuie|wischer/i, "wipers"],
  [/chapa|pintura|bate-chapa|polimento|carrocer|bodywork|paint|carrosser|peinture|karosser|lack/i, "bodywork"],
  [/inspe|ipo|itv|verifica|check|contrôle|prüf|tüv|hauptunters/i, "inspection"],
  [/motor|junta|culassa|turbo|injet|inyect|engine|moteur/i, "engine"],
  [/óleo|aceite|\boil\b|huile|(^|\s)öl/i, "oil"],
  [/filtro|filter|filtre/i, "oilFilter"],
  [/níve|nivel|level|niveau|füllst/i, "cooling"],
];
export function serviceIcon(name = "") {
  const want = name.trim().toLowerCase();
  // O nome guardado (em português) ou o nome traduzido, se alguém o escreveu à mão.
  const exact = EXTRA_SERVICES.find((x) => x.name.toLowerCase() === want || t(x.name).toLowerCase() === want);
  if (exact) return exact.icon;
  return ICON_WORDS.find(([re]) => re.test(name))?.[1] || "other";
}

// Nomes usados antes; os serviços já guardados aparecem com os nomes novos.
const OLD_FILTER_NAMES = {
  "Óleo": "Filtro de óleo",
  "Ar do motor": "Filtro de ar",
  "Ar da cabine": "Filtro de habitáculo",
  "Combustível": "Filtro de combustível",
};
export const filterNames = (filters) => [...new Set((filters || []).map((f) => OLD_FILTER_NAMES[f] || f))];
/** "Óleo, Ar, Combustível" — nomes curtos para mostrar em pouco espaço. */
export const filterList = (filters) => filterNames(filters).map(filterShort).join(", ");
export const SERVICE_TITLES = [k("Mudança de óleo"), k("Revisão"), k("Reparação"), k("Inspeção pré-IPO"), k("Outro")];

export const todayISO = () => new Date().toISOString().slice(0, 10);

export const fmtKm = (n) => (n == null || n === "" || Number.isNaN(Number(n)) ? "—" : `${formatNumber(Number(n))} km`);

/** Data no formato da língua escolhida (ver i18n.js). */
export const fmtDate = (iso) => formatDate(iso);

export function addMonths(iso, months) {
  const d = new Date(`${iso}T12:00:00`);
  d.setMonth(d.getMonth() + Number(months || 0));
  return d.toISOString().slice(0, 10);
}

/** Dias de hoje até `iso` (negativo se já passou). */
export function daysUntil(iso) {
  if (!iso) return null;
  const a = new Date(`${todayISO()}T12:00:00`);
  const b = new Date(`${iso.slice(0, 10)}T12:00:00`);
  return Math.round((b - a) / 86400000);
}

export const vehicleName = (v) => [v.make, v.model, v.year].filter(Boolean).join(" ");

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

// "label" é lido na altura, para vir na língua escolhida.
export const STATUS = {
  ok: { get label() { return t("Em dia"); }, color: "var(--c-ok)", rgb: "var(--c-ok-rgb)" },
  soon: { get label() { return t("A vencer"); }, color: "var(--c-warn)", rgb: "var(--c-warn-rgb)" },
  overdue: { get label() { return t("Atrasado"); }, color: "var(--c-danger)", rgb: "var(--c-danger-rgb)" },
  none: { get label() { return t("Sem revisão"); }, color: "var(--c-subtle)", rgb: "var(--c-subtle-rgb)" },
};

/** Converte um número português/internacional para o formato do wa.me. */
export function waNumber(phone) {
  let d = String(phone || "").replace(/\D/g, "");
  if (!d) return "";
  if (d.startsWith("00")) d = d.slice(2);
  if (d.length === 9 && /^[29]/.test(d)) d = `351${d}`;
  return d;
}

export function waLink(phone, text) {
  const n = waNumber(phone);
  const q = text ? `?text=${encodeURIComponent(text)}` : "";
  return n ? `https://wa.me/${n}${q}` : `https://wa.me/${q}`;
}

export const portalUrl = (token) => `${window.location.origin}${getPortalPrefix()}/v/${token}`;

const hello = (clientName) => {
  const first = (clientName || "").split(" ")[0];
  return first ? t("Olá {name}", { name: first }) : t("Olá");
};

export function reminderText(vehicle, st, workshop, clientName) {
  const parts = [];
  if (st.nextKm != null) parts.push(t("aos {km}", { km: fmtKm(st.nextKm) }));
  if (st.nextDate) parts.push(t("até {date}", { date: fmtDate(st.nextDate) }));
  const vars = {
    hi: hello(clientName),
    workshop: workshop?.name || t("oficina"),
    vehicle: vehicleName(vehicle),
    plate: vehicle.plate,
    when: parts.length ? ` (${parts.join(t(" ou "))})` : "",
    url: portalUrl(vehicle.public_token),
  };
  return st.status === "overdue"
    ? t("{hi}! Aqui é da {workshop}. O seu {vehicle} ({plate}) já passou a data/quilometragem da próxima revisão{when}. Quer marcar? Pode ver o histórico aqui: {url}", vars)
    : t("{hi}! Aqui é da {workshop}. O seu {vehicle} ({plate}) está quase na altura da próxima revisão{when}. Quer marcar? Pode ver o histórico aqui: {url}", vars);
}

export function shareText(vehicle, workshop, clientName) {
  return t("{hi}! Obrigado pela visita à {workshop}. Aqui está o histórico digital do seu {plate}, com o que foi feito e a próxima revisão: {url}", {
    hi: hello(clientName),
    workshop: workshop?.name || t("oficina"),
    plate: vehicle.plate,
    url: portalUrl(vehicle.public_token),
  });
}

/** Lê uma imagem (File/Blob) e reduz para caber em `max`px, devolvendo um data URL JPEG/PNG. */
export function resizeImage(file, max, type = "image/jpeg", quality = 0.82) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const canvas = document.createElement("canvas");
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext("2d").drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL(type, quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}

/** Matrícula em maiúsculas; 6 letras/algarismos seguidos ficam no formato AA-00-AA. */
export function normalizePlate(p) {
  const clean = String(p || "").toUpperCase().replace(/\s+/g, "").replace(/[^A-Z0-9-]/g, "");
  return /^[A-Z0-9]{6}$/.test(clean) ? clean.replace(/^(..)(..)(..)$/, "$1-$2-$3") : clean;
}
