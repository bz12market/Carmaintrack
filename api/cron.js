// GET /api/cron — corre uma vez por dia (Vercel Cron, ver vercel.json).
//  1) Lembretes automáticos por SMS (extra pago): para cada oficina com o extra
//     ativo e a opção ligada, envia um SMS a cada cliente cuja revisão está a
//     vencer ou atrasada e que ainda não recebeu lembrete dessa revisão.
//  2) À segunda-feira, o resumo semanal por email ao dono da oficina:
//     "esta semana tem N lembretes por enviar".
// A Vercel envia "Authorization: Bearer <CRON_SECRET>". Para testar à mão:
//   curl -H "Authorization: Bearer $CRON_SECRET" "https://.../api/cron?digest=1"
import { ADDON } from "../src/config/plans.js";
import { waNumber } from "../src/lib/status.js";
import { digestEmail, logKey, pendingReminders, smsBody, smsSegments } from "./_reminders.js";
import { fetchAll } from "../src/lib/paged.js";
import { HttpError, appOrigin, env, getAdmin, handle, json } from "./_lib.js";

const ACTIVE = ["active", "trialing", "past_due"];
const TIME_BUDGET_MS = 50_000; // a função tem até 60 s (vercel.json)

export const GET = handle(async (request) => {
  const secret = env("CRON_SECRET");
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) throw new HttpError(401, "Sem autorização.");

  const url = new URL(request.url);
  const digestDay = url.searchParams.get("digest") === "1" || new Date().getUTCDay() === 1;
  const origin = appOrigin(request);
  const admin = getAdmin();
  const started = Date.now();
  const report = { workshops: 0, sms_sent: 0, sms_failed: 0, sms_quota: 0, digests: 0, unfinished: 0 };

  const [workshops, subs] = await Promise.all([
    fetchAll(() =>
      admin
        .from("workshops")
        .select("id, name, owner_id, phone, whatsapp, warn_km, warn_days, auto_reminders, reminder_lang, weekly_digest")
        .order("id")
    ),
    fetchAll(() => admin.from("subscriptions").select("user_id, status, addon_status").in("status", ACTIVE).order("user_id")),
  ]);
  const subByUser = new Map(subs.map((s) => [s.user_id, s]));

  for (const w of workshops) {
    const sub = subByUser.get(w.owner_id);
    if (!sub) continue; // sem subscrição ativa
    const sms = w.auto_reminders && ACTIVE.includes(sub.addon_status) && smsConfigured();
    const digest = digestDay && w.weekly_digest && emailConfigured();
    if (!sms && !digest) continue;
    if (Date.now() - started > TIME_BUDGET_MS) {
      report.unfinished++;
      continue;
    }
    report.workshops++;
    try {
      const d = await workshopData(admin, w.id);
      if (sms) await sendSmsReminders(admin, w, d, origin, report);
      if (digest) await sendDigest(admin, w, d, origin, report);
    } catch (err) {
      console.error(`cron: oficina ${w.id}`, err);
    }
  }

  return json(200, report);
});

// --- Dados ------------------------------------------------------------------

async function workshopData(admin, workshopId) {
  const [vehicles, services, clients, logs] = await Promise.all([
    fetchAll(() =>
      admin
        .from("vehicles")
        .select("id, plate, make, model, year, current_km, client_id, reminders_enabled, public_token")
        .eq("workshop_id", workshopId)
        .order("id")
    ),
    fetchAll(() =>
      admin.from("services").select("id, vehicle_id, date, km, next_km, next_date, created_at").eq("workshop_id", workshopId).order("id")
    ),
    fetchAll(() => admin.from("clients").select("id, name, phone").eq("workshop_id", workshopId).order("id")),
    fetchAll(() =>
      admin.from("reminder_log").select("vehicle_id, service_id, kind, channel, status, segments, created_at").eq("workshop_id", workshopId).order("id")
    ),
  ]);
  return { vehicles, services, clients, logs };
}

// --- SMS (Twilio) -------------------------------------------------------------

const smsConfigured = () => !!(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && (env("TWILIO_FROM") || env("TWILIO_MESSAGING_SERVICE_SID")));

async function twilioSend(to, body) {
  const sid = env("TWILIO_ACCOUNT_SID");
  const form = new URLSearchParams({ To: to, Body: body });
  if (env("TWILIO_MESSAGING_SERVICE_SID")) form.set("MessagingServiceSid", env("TWILIO_MESSAGING_SERVICE_SID"));
  else form.set("From", env("TWILIO_FROM"));
  const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Messages.json`, {
    method: "POST",
    headers: {
      authorization: `Basic ${Buffer.from(`${sid}:${env("TWILIO_AUTH_TOKEN")}`).toString("base64")}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: form,
  });
  const out = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(out.message || `Twilio ${res.status}`);
  return out;
}

async function sendSmsReminders(admin, w, d, origin, report) {
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const month = monthStart.toISOString().slice(0, 7);
  let used = d.logs
    .filter((l) => l.channel === "sms" && l.status === "sent" && String(l.created_at).slice(0, 7) === month)
    .reduce((n, l) => n + (l.segments || 1), 0);
  // Um SMS que já falhou para esta revisão não é repetido todos os dias.
  const tried = new Set(d.logs.filter((l) => l.channel === "sms").map((l) => logKey(l.vehicle_id, l.service_id, l.kind)));
  const lang = w.reminder_lang || "pt-PT";

  for (const { v, st, client } of pendingReminders(w, d)) {
    const number = waNumber(client?.phone);
    if (!/^\d{10,15}$/.test(number) || !v.public_token) continue;
    if (tried.has(logKey(v.id, st.last?.id, st.status))) continue;
    const body = smsBody(lang, w, v, st, origin);
    const segments = smsSegments(body);
    if (used + segments > ADDON.sms) {
      report.sms_quota++;
      continue;
    }

    // Primeiro reserva o envio (índice único reminder_log_once): duas execuções
    // ao mesmo tempo não enviam o mesmo lembrete duas vezes.
    const row = {
      workshop_id: w.id,
      vehicle_id: v.id,
      service_id: st.last?.id ?? null,
      kind: st.status,
      channel: "sms",
      status: "sent",
      phone: `+${number}`,
      segments,
      sent_by: null,
    };
    const { data: reserved, error } = await admin.from("reminder_log").insert(row).select("id").single();
    if (error) {
      if (error.code === "23505") continue; // já enviado
      throw error;
    }
    try {
      const msg = await twilioSend(`+${number}`, body);
      const real = Number(msg.num_segments) || segments;
      used += real;
      report.sms_sent++;
      await admin.from("reminder_log").update({ provider_id: msg.sid, segments: real }).eq("id", reserved.id);
      d.logs.push({ ...row, segments: real, created_at: new Date().toISOString() });
    } catch (err) {
      report.sms_failed++;
      await admin.from("reminder_log").update({ status: "failed", segments: 0, error: String(err.message || err).slice(0, 300) }).eq("id", reserved.id);
      d.logs.push({ ...row, status: "failed", segments: 0, created_at: new Date().toISOString() });
    }
  }
}

// --- Resumo semanal (Resend) ------------------------------------------------

const emailConfigured = () => !!(env("RESEND_API_KEY") && env("EMAIL_FROM"));

async function sendDigest(admin, w, d, origin, report) {
  const pending = pendingReminders(w, d);
  if (!pending.length) return;
  const { data, error } = await admin.auth.admin.getUserById(w.owner_id);
  if (error || !data?.user?.email) return;
  const lang = data.user.user_metadata?.lang || w.reminder_lang || "pt-PT";
  const { subject, html } = digestEmail(lang, w, pending, origin);
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify({ from: env("EMAIL_FROM"), to: [data.user.email], subject, html }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
  report.digests++;
}
