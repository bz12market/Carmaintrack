// POST /api/feedback (com sessão) { kind, message, page } -> { ok, item }
// Mensagem de uma oficina para a equipa do Carmaintrack (sugestão, problema,
// reclamação, elogio...). Fica na tabela feedback e é enviada por email para
// FEEDBACK_EMAIL (pelo Resend), com "Responder" a ir para quem escreveu.
import { HttpError, env, getAdmin, handle, json, readJson, requestLang, userFromRequest } from "./_lib.js";
import { escapeHtml } from "./_reminders.js";

const KINDS = {
  sugestao: "Sugestão",
  problema: "Problema / erro",
  reclamacao: "Reclamação",
  elogio: "Elogio",
  outro: "Outro assunto",
};
const MAX_PER_DAY = 10;

export const POST = handle(async (request) => {
  const user = await userFromRequest(request);
  const body = await readJson(request);
  const kind = KINDS[body.kind] ? body.kind : "outro";
  const message = String(body.message || "").trim();
  if (message.length < 5) throw new HttpError(400, "Escreva a sua mensagem.");
  if (message.length > 5000) throw new HttpError(400, "A mensagem é demasiado longa (máximo 5000 caracteres).");

  const admin = getAdmin();
  const since = new Date(Date.now() - 864e5).toISOString();
  const { count, error: cError } = await admin
    .from("feedback")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .gte("created_at", since);
  if (cError) throw cError;
  if (count >= MAX_PER_DAY) throw new HttpError(429, "Já enviou muitas mensagens hoje. Tente de novo amanhã.");

  // Contexto para quem lê: oficina, papel na equipa e subscrição.
  const { data: member } = await admin.from("workshop_members").select("workshop_id, role").eq("user_id", user.id).maybeSingle();
  const { data: workshop } = member
    ? await admin.from("workshops").select("id, name, phone, owner_id").eq("id", member.workshop_id).maybeSingle()
    : { data: null };
  const { data: sub } = await admin
    .from("subscriptions")
    .select("status, plan, addon_status")
    .eq("user_id", workshop?.owner_id || user.id)
    .maybeSingle();
  const context = {
    lang: requestLang(request),
    page: String(body.page || "").slice(0, 200) || null,
    role: member?.role || null,
    plan: sub?.plan || null,
    status: sub?.status || null,
    addon: sub?.addon_status || null,
    browser: (request.headers.get("user-agent") || "").slice(0, 300),
  };

  const { data: item, error } = await admin
    .from("feedback")
    .insert({ user_id: user.id, workshop_id: workshop?.id || null, email: user.email || "", kind, message, context })
    .select("id, kind, message, status, created_at")
    .single();
  if (error) throw error;

  // O email é um extra: a mensagem já está guardada, por isso uma falha aqui não é um erro.
  try {
    await notify({ item, user, workshop, context });
  } catch (err) {
    console.error("feedback: email", err.message || err);
  }
  return json(200, { ok: true, item });
});

async function notify({ item, user, workshop, context }) {
  const to = env("FEEDBACK_EMAIL");
  if (!to || !env("RESEND_API_KEY") || !env("EMAIL_FROM")) return;
  const rows = [
    ["Oficina", workshop ? `${workshop.name}${workshop.phone ? ` · ${workshop.phone}` : ""}` : "—"],
    ["Quem escreveu", `${user.email} (${context.role === "owner" ? "dono" : context.role === "member" ? "equipa" : "sem oficina"})`],
    ["Subscrição", [context.plan, context.status, context.addon && `SMS: ${context.addon}`].filter(Boolean).join(" · ") || "—"],
    ["Língua · página", `${context.lang} · ${context.page || "—"}`],
    ["Browser", context.browser || "—"],
  ]
    .map(([k, v]) => `<tr><td style="padding:4px 12px 4px 0;color:#5b6f73;white-space:nowrap;">${k}</td><td style="padding:4px 0;">${escapeHtml(v)}</td></tr>`)
    .join("");
  const html = `<div style="font-family:Arial,Helvetica,sans-serif;color:#10282f;max-width:640px;">
    <h2 style="margin:0 0 12px;">${escapeHtml(KINDS[item.kind])}</h2>
    <div style="white-space:pre-wrap;font-size:15px;line-height:1.5;background:#eef3f2;border-radius:12px;padding:16px;">${escapeHtml(item.message)}</div>
    <table style="margin-top:16px;font-size:13px;border-collapse:collapse;">${rows}</table>
    <p style="font-size:12px;color:#7b8c8f;">Responda a este email para responder à oficina. Id: ${item.id}</p>
  </div>`;
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${env("RESEND_API_KEY")}`, "content-type": "application/json" },
    body: JSON.stringify({
      from: env("EMAIL_FROM"),
      to: [to],
      reply_to: user.email || undefined,
      subject: `[Carmaintrack] ${KINDS[item.kind]} · ${workshop?.name || user.email}`,
      html,
    }),
  });
  if (!res.ok) throw new Error(`Resend ${res.status}: ${await res.text()}`);
}
