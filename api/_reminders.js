// Textos e regras dos lembretes automáticos, usados por api/cron.js
// (separados para poderem ser testados sem enviar nada).
import { DIGEST, SMS_CONTACT, SMS_TEXT } from "../src/config/reminders.js";
import { INTL, translate } from "../src/lib/translate.js";
import { vehicleStatus } from "../src/lib/status.js";

export const logKey = (vehicleId, serviceId, kind) => `${vehicleId}:${serviceId ?? ""}:${kind}`;

/** Veículos com a revisão a vencer ou atrasada e sem lembrete enviado (desta revisão e deste estado). */
export function pendingReminders(w, d) {
  const sent = new Set(d.logs.filter((l) => l.status === "sent").map((l) => logKey(l.vehicle_id, l.service_id, l.kind)));
  const clientById = new Map(d.clients.map((c) => [c.id, c]));
  const out = [];
  for (const v of d.vehicles) {
    if (v.reminders_enabled === false) continue;
    const st = vehicleStatus(v, d.services, w);
    if (st.status !== "soon" && st.status !== "overdue") continue;
    if (sent.has(logKey(v.id, st.last?.id, st.status))) continue;
    out.push({ v, st, client: clientById.get(v.client_id) });
  }
  // Atrasados primeiro.
  return out.sort((a, b) => (a.st.status === b.st.status ? 0 : a.st.status === "overdue" ? -1 : 1));
}

/** Só caracteres do alfabeto GSM básico (sem acentos): 160 caracteres por SMS em vez de 70. */
export function gsmText(text) {
  return text
    .replace(/€/g, "EUR")
    .replace(/ß/g, "ss")
    .replace(/[‘’´`]/g, "'")
    .replace(/[“”«»]/g, '"')
    .replace(/[–—]/g, "-")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^\x20-\x7e\n]/g, "")
    .replace(/[\[\]{}\\^~|]/g, ""); // ocupam 2 caracteres em GSM
}

export const smsSegments = (text) => (text.length <= 160 ? 1 : Math.ceil(text.length / 153));

export function formatDate(lang, iso) {
  return new Intl.DateTimeFormat(INTL[lang] || "pt-PT", { day: "2-digit", month: "2-digit", year: "numeric" }).format(
    new Date(`${String(iso).slice(0, 10)}T12:00:00Z`)
  );
}

export function smsBody(lang, w, v, st, origin) {
  const when = st.nextDate
    ? ` (${formatDate(lang, st.nextDate)})`
    : st.nextKm != null
      ? ` (${new Intl.NumberFormat(INTL[lang] || "pt-PT").format(st.nextKm)} km)`
      : "";
  const phone = String(w.phone || w.whatsapp || "").replace(/\s+/g, "");
  const text = (contact) =>
    gsmText(
      translate(lang, SMS_TEXT[st.status], {
        workshop: (w.name || "").trim().slice(0, 30),
        plate: v.plate,
        when,
        contact,
        url: `${origin}/v/${v.public_token}`,
      })
    );
  // O contacto da oficina só vai se o SMS continuar a caber numa mensagem.
  const full = phone ? text(translate(lang, SMS_CONTACT, { phone })) : "";
  return full && full.length <= 160 ? full : text("");
}

export const escapeHtml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

export function digestEmail(lang, w, pending, origin) {
  const tr = (key, vars) => translate(lang, key, vars);
  const n = pending.length;
  const subject = n === 1 ? tr(DIGEST.subjectOne) : tr(DIGEST.subject, { n });
  const rows = pending
    .slice(0, 10)
    .map(({ v, client, st }) => {
      const color = st.status === "overdue" ? "#b91c1c" : "#b45309";
      const name = [v.make, v.model].filter(Boolean).join(" ");
      return `<tr>
        <td style="padding:8px 0;border-bottom:1px solid #e5ecea;font-family:monospace;font-weight:bold;">${escapeHtml(v.plate)}</td>
        <td style="padding:8px;border-bottom:1px solid #e5ecea;color:#3d5257;">${escapeHtml(client?.name || name)}</td>
        <td style="padding:8px 0;border-bottom:1px solid #e5ecea;text-align:right;color:${color};font-weight:bold;">${escapeHtml(tr(DIGEST[st.status]))}</td>
      </tr>`;
    })
    .join("");
  const more = n > 10 ? `<p style="margin:8px 0 0;font-size:13px;color:#5b6f73;">${escapeHtml(tr(DIGEST.more, { n: n - 10 }))}</p>` : "";
  const html = `<!doctype html><html><body style="margin:0;padding:0;background:#eef3f2;font-family:Arial,Helvetica,sans-serif;color:#10282f;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#eef3f2;padding:32px 12px;"><tr><td align="center">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border-radius:16px;overflow:hidden;">
    <tr><td style="background:#0f766e;padding:20px 28px;color:#ffffff;font-size:20px;font-weight:bold;">Carmaintrack · ${escapeHtml(w.name)}</td></tr>
    <tr><td style="padding:28px;">
      <h1 style="margin:0 0 12px;font-size:22px;">${escapeHtml(subject)}</h1>
      <p style="margin:0 0 16px;font-size:15px;line-height:1.5;color:#3d5257;">${escapeHtml(tr(DIGEST.intro))}</p>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">${rows}</table>
      ${more}
      <p style="margin:24px 0;"><a href="${origin}/app/lembretes" style="display:inline-block;background:#0f766e;color:#ffffff;text-decoration:none;font-weight:bold;font-size:15px;padding:12px 22px;border-radius:10px;">${escapeHtml(tr(DIGEST.button))}</a></p>
      <p style="margin:0;font-size:12px;line-height:1.5;color:#7b8c8f;">${escapeHtml(tr(DIGEST.footer))}</p>
    </td></tr>
  </table></td></tr></table></body></html>`;
  return { subject, html };
}
