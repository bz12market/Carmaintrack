import { createClient } from "@supabase/supabase-js";
import { demoSeed } from "./demoSeed.js";
import { fetchAll } from "./paged.js";
import { resizeImage } from "./util.js";
import { getLanguage, t } from "./i18n.js";

// O URL tem de ser só a origem do projeto (https://xxxx.supabase.co). Se for
// colado com um caminho (p.ex. ".../rest/v1/"), o Supabase responde
// "Invalid path specified in request URL", por isso fica só a origem.
function projectUrl(raw) {
  const value = (raw || "").trim();
  if (!value) return "";
  try {
    return new URL(value).origin;
  } catch {
    return value;
  }
}

const url = projectUrl(import.meta.env.VITE_SUPABASE_URL);
const key = (import.meta.env.VITE_SUPABASE_ANON_KEY || "").trim();

// Links dos emails do Supabase que pedem para definir a palavra-passe:
// "recovery" (esqueci-me) e "invite" (boas-vindas depois de subscrever).
// O Supabase limpa o URL ao arrancar, por isso isto é lido antes de criar o cliente.
export const passwordLinkType =
  typeof window !== "undefined" ? (window.location.hash.match(/type=(recovery|invite)/) || [])[1] || null : null;

/** Há um projeto Supabase configurado (produção). */
export const isConfigured = !!url && !!key;
export const supabase = isConfigured ? createClient(url, key) : null;

// Modo demonstração: dados de exemplo no localStorage deste browser, sem
// login. É usado em /demo e sempre que o Supabase não está configurado.
export let isDemo = !isConfigured;
export function setDemo(on) {
  isDemo = on || !isConfigured;
}

export const TABLES = ["clients", "vehicles", "services"];

const uuid = () =>
  crypto.randomUUID?.() ??
  "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) =>
    (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16)
  );

export const newToken = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => b.toString(16).padStart(2, "0")).join("");

// --- Modo demonstração ----------------------------------------------------
// A demo é só para ver: mostra sempre os dados de exemplo (em memória, nada
// fica guardado) e não deixa gravar nem apagar. Os formulários abrem, mas ao
// guardar aparece o convite para subscrever (ver AdminApp em App.jsx).

let demoData = null;
const demoRead = () => (demoData ||= demoSeed());

/** Erro de quem tenta gravar na demo. `demo: true` deixa os ecrãs ignorá-lo (já há um aviso próprio). */
export class DemoReadOnlyError extends Error {
  constructor() {
    super(t("A demonstração serve só para ver: não é possível guardar nem apagar."));
    this.demo = true;
  }
}

// --- Autenticação -----------------------------------------------------------

export async function getSession() {
  if (isDemo) return { user: { email: "demo@carmaintrack.app" } };
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb) {
  if (isDemo) return () => {};
  const { data } = supabase.auth.onAuthStateChange((event, session) => cb(session, event));
  return () => data.subscription.unsubscribe();
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
}

// As contas são criadas pelo servidor depois do pagamento (api/register.js),
// por isso aqui não há registo, só recuperação da palavra-passe.
export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: `${window.location.origin}/app`,
  });
  if (error) throw error;
}

export async function updatePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (error) throw error;
}

/**
 * Subscrição que vale para a conta com sessão iniciada (ou null): a própria ou,
 * para quem faz parte da equipa de uma oficina, a do dono.
 * { status, plan, current_period_end, cancel_at_period_end, addon_status, addon_period_end, has_stripe, is_owner }
 */
export async function getSubscription() {
  if (isDemo) return { status: "active", demo: true, is_owner: true };
  const { data, error } = await supabase.rpc("my_subscription");
  if (error) throw error;
  return data;
}

/** Envia uma mensagem à equipa do Carmaintrack (api/feedback.js). */
export async function sendFeedback(kind, message) {
  if (isDemo) throw new DemoReadOnlyError();
  const { item } = await api("feedback", { kind, message, page: window.location.pathname });
  return item;
}

/** Mensagens que esta conta já enviou (as mais recentes primeiro). */
export async function listFeedback() {
  if (isDemo) return [];
  const { data, error } = await supabase
    .from("feedback")
    .select("id, kind, message, status, created_at")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw error;
  return data;
}

/** Equipa da oficina (api/team.js): { members, isOwner, max }. */
export async function teamAction(action, body = {}) {
  if (isDemo) {
    if (action !== "list") throw new DemoReadOnlyError();
    return {
      isOwner: true,
      max: 10,
      members: [
        { user_id: "demo-1", email: "geral@oficina-exemplo.pt", role: "owner", pending: false },
        { user_id: "demo-2", email: "rui.mecanico@oficina-exemplo.pt", role: "member", pending: false },
      ],
    };
  }
  return api("team", { action, ...body });
}

export const ACTIVE_STATUSES = ["active", "trialing", "past_due"];
export const isActive = (sub) => !!sub && ACTIVE_STATUSES.includes(sub.status);

/** Chama uma função do servidor (/api/...) com o token da sessão. */
export async function api(path, body) {
  // A língua vai no pedido: o servidor usa-a no pagamento (Stripe) e no email de boas-vindas.
  const headers = { "content-type": "application/json", "x-carmaintrack-lang": getLanguage() };
  if (supabase) {
    const { data } = await supabase.auth.getSession();
    if (data.session) headers.authorization = `Bearer ${data.session.access_token}`;
  }
  const res = await fetch(`/api/${path}`, { method: "POST", headers, body: JSON.stringify(body || {}) });
  const json = await res.json().catch(() => ({}));
  // As mensagens do servidor vêm em português e são traduzidas aqui (são chaves de tradução).
  if (!res.ok)
    throw Object.assign(new Error(json.error ? t(json.error) : t("Erro {status}", { status: res.status })), { status: res.status });
  return json;
}

/**
 * Guarda a língua da app na conta (user_metadata.lang), para os emails do
 * Supabase (recuperar a palavra-passe) saírem na mesma língua.
 */
export async function saveUserLanguage(lang) {
  if (isDemo || !supabase) return;
  const { error } = await supabase.auth.updateUser({ data: { lang } });
  if (error) console.warn("Não foi possível guardar a língua na conta:", error.message);
}

// --- Identificação pela matrícula -------------------------------------------

// Na demonstração não há serviço de matrículas: os veículos de exemplo dão os
// seus próprios dados e as outras matrículas dão um carro de exemplo.
const SAMPLE_CARS = [
  { make: "Renault", model: "Clio", engine: "1.0 TCe" },
  { make: "Peugeot", model: "208", engine: "1.2 PureTech" },
  { make: "Volkswagen", model: "Golf", engine: "2.0 TDI" },
  { make: "Toyota", model: "Yaris", engine: "1.5 Hybrid" },
  { make: "Mercedes-Benz", model: "Classe A", engine: "180 d" },
  { make: "Seat", model: "Ibiza", engine: "1.0 TSI" },
  { make: "Citroën", model: "C3", engine: "1.2 PureTech" },
  { make: "BMW", model: "Série 1", engine: "116d" },
];

/**
 * Identifica o veículo pela matrícula: { found, make, model, engine, year }.
 * Fora da demo usa api/plate-lookup.js (serviço RegCheck, com cache).
 */
export async function lookupPlate(plate) {
  if (!isDemo) return api("plate-lookup", { plate });
  await new Promise((r) => setTimeout(r, 400));
  const known = demoSeed().vehicles.find((x) => x.plate === plate);
  if (known) {
    const [model, ...rest] = known.model.split(" ");
    return { found: true, make: known.make, model, engine: rest.join(" "), year: known.year, sample: true };
  }
  const hash = [...plate].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const car = SAMPLE_CARS[hash % SAMPLE_CARS.length];
  return { found: true, ...car, year: 2012 + (hash % 12), sample: true };
}

export async function signOut() {
  if (!isDemo) await supabase.auth.signOut();
}

// --- Dados da oficina -------------------------------------------------------

export async function loadAll() {
  if (isDemo) return demoRead();

  let { data: workshop, error } = await supabase.from("workshops").select("*").maybeSingle();
  if (error) throw error;
  if (!workshop) {
    const res = await supabase.from("workshops").insert({}).select().single();
    if (res.error) throw res.error;
    workshop = res.data;
  }

  // Às páginas: o Supabase devolve no máximo 1000 linhas por pedido.
  const [results, reminders] = await Promise.all([
    Promise.all(TABLES.map((t) => fetchAll(() => supabase.from(t).select("*").order("created_at").order("id")))),
    fetchAll(() =>
      supabase
        .from("reminder_log")
        .select("id, vehicle_id, service_id, kind, channel, status, segments, error, created_at")
        .order("created_at")
        .order("id")
    ),
  ]);
  const out = { workshop, reminders };
  results.forEach((rows, i) => (out[TABLES[i]] = rows));
  return out;
}

/** Regista um lembrete enviado à mão pelo WhatsApp (partilhado com a equipa). */
export async function logReminder(vehicle, st) {
  if (isDemo) throw new DemoReadOnlyError();
  const { data, error } = await supabase
    .from("reminder_log")
    .insert({ vehicle_id: vehicle.id, service_id: st.last?.id ?? null, kind: st.status, channel: "whatsapp" })
    .select("id, vehicle_id, service_id, kind, channel, status, segments, error, created_at")
    .single();
  // Já registado (por outra pessoa da equipa ou por SMS): não é um erro.
  if (error && error.code !== "23505") throw error;
  return data;
}

/** Insere ou atualiza uma linha e devolve-a tal como ficou guardada. */
export async function saveRow(table, row) {
  if (isDemo) throw new DemoReadOnlyError();

  const query = row.id
    ? supabase.from(table).update(row).eq("id", row.id)
    : supabase.from(table).insert(row);
  const { data, error } = await query.select().single();
  if (error) throw error;
  return data;
}

export async function removeRow(table, id) {
  if (isDemo) throw new DemoReadOnlyError();
  // Os ficheiros das fotografias não são apagados em cascata: apaga-os primeiro.
  if (table === "vehicles") {
    const { data: photos } = await supabase.from("vehicle_photos").select("path").eq("vehicle_id", id);
    if (photos?.length) await supabase.storage.from(PHOTO_BUCKET).remove(photos.map((p) => p.path));
  }
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw error;
}

/**
 * Importação (src/lib/importData.js): cria os clientes novos e depois os
 * veículos, em lotes. Devolve { clients, vehicles } tal como ficaram guardados.
 */
export async function importRecords(plan, onProgress = () => {}) {
  if (isDemo) throw new DemoReadOnlyError();
  const BATCH = 500;
  const refToId = {};
  const savedClients = [];
  const total = plan.clients.length + plan.vehicles.length;
  let done = 0;

  for (let i = 0; i < plan.clients.length; i += BATCH) {
    const chunk = plan.clients.slice(i, i + BATCH);
    const { data, error } = await supabase
      .from("clients")
      .insert(chunk.map(({ ref, ...c }) => c)) // eslint-disable-line no-unused-vars
      .select();
    if (error) throw error;
    // O Postgres devolve as linhas pela ordem em que foram inseridas.
    data.forEach((row, j) => (refToId[chunk[j].ref] = row.id));
    savedClients.push(...data);
    onProgress((done += chunk.length), total);
  }

  const savedVehicles = [];
  for (let i = 0; i < plan.vehicles.length; i += BATCH) {
    const chunk = plan.vehicles.slice(i, i + BATCH).map(({ clientRef, ...v }) => ({
      ...v,
      client_id: clientRef ? refToId[clientRef] || clientRef : null,
    }));
    const { data, error } = await supabase.from("vehicles").insert(chunk).select();
    if (error) throw error;
    savedVehicles.push(...data);
    onProgress((done += chunk.length), total);
  }
  return { clients: savedClients, vehicles: savedVehicles };
}

// --- Fotografias dos veículos ------------------------------------------------
// Supabase: ficheiros no bucket privado "vehicle-photos" (pasta da oficina) e
// uma linha em vehicle_photos. Demo: imagens reduzidas no localStorage.

const PHOTO_BUCKET = "vehicle-photos";

/** Fotografias de um veículo, da mais antiga para a mais recente: [{ id, url, path }]. */
export async function listPhotos(vehicleId) {
  if (isDemo) return (demoRead().photos || []).filter((p) => p.vehicle_id === vehicleId);
  const { data, error } = await supabase
    .from("vehicle_photos")
    .select("*")
    .eq("vehicle_id", vehicleId)
    .order("created_at", { ascending: true });
  if (error) throw error;
  if (!data.length) return [];
  const { data: signed, error: signError } = await supabase.storage
    .from(PHOTO_BUCKET)
    .createSignedUrls(data.map((p) => p.path), 3600);
  if (signError) throw signError;
  return data.map((p, i) => ({ ...p, url: signed[i]?.signedUrl }));
}

/** Acrescenta uma fotografia (ficheiro de imagem) a um veículo, já reduzida. */
export async function addPhoto(vehicle, workshopId, file) {
  if (isDemo) throw new DemoReadOnlyError();
  const dataUrl = await resizeImage(file, 1600, "image/jpeg", 0.82);
  const blob = await (await fetch(dataUrl)).blob();
  const path = `${workshopId}/${vehicle.id}/${uuid()}.jpg`;
  const { error: upError } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (upError) throw upError;
  const { data, error } = await supabase.from("vehicle_photos").insert({ vehicle_id: vehicle.id, path }).select().single();
  if (error) {
    await supabase.storage.from(PHOTO_BUCKET).remove([path]);
    throw error;
  }
  return { ...data, url: dataUrl };
}

export async function removePhoto(photo) {
  if (isDemo) throw new DemoReadOnlyError();
  await supabase.storage.from(PHOTO_BUCKET).remove([photo.path]);
  const { error } = await supabase.from("vehicle_photos").delete().eq("id", photo.id);
  if (error) throw error;
}

/** Versão reduzida (para a foto principal do veículo e do portal) de uma fotografia. */
export async function photoAsMainImage(photo) {
  let source = photo.url;
  if (!isDemo) {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(photo.path);
    if (error) throw error;
    source = data;
  } else {
    source = await (await fetch(photo.url)).blob();
  }
  return resizeImage(source, 900);
}

// --- Portal público ---------------------------------------------------------

export async function getPublicVehicle(token) {
  if (isDemo) {
    const data = demoRead();
    const v = data.vehicles.find((x) => x.public_token === token);
    if (!v) return null;
    const owner = data.clients.find((c) => c.id === v.client_id);
    const services = data.services
      .filter((s) => s.vehicle_id === v.id)
      .sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return { vehicle: v, owner_name: owner?.name, workshop: data.workshop, services };
  }
  const { data, error } = await supabase.rpc("public_vehicle", { p_token: token });
  if (error) throw error;
  return data;
}
