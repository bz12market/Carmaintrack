// POST /api/stripe-webhook — o Stripe avisa aqui de novas subscrições,
// renovações, falhas de pagamento e cancelamentos.
// Eventos a ativar no Stripe: checkout.session.completed e
// customer.subscription.created/updated/deleted.
// O extra "lembretes automáticos" (api/addon.js) é outra subscrição, marcada com
// metadata.addon: atualiza só as colunas addon_* da conta do dono.
import { ADDON } from "../src/config/plans.js";
import { HttpError, appOrigin, env, getAdmin, getStripe, handle, json, subscriptionRow } from "./_lib.js";
import { provisionFromCheckout } from "./_account.js";

export const POST = handle(async (request) => {
  const secret = env("STRIPE_WEBHOOK_SECRET");
  if (!secret) throw new Error("STRIPE_WEBHOOK_SECRET não está definida.");

  const payload = await request.text();
  let event;
  try {
    event = await getStripe().webhooks.constructEventAsync(payload, request.headers.get("stripe-signature"), secret);
  } catch {
    throw new HttpError(400, "Assinatura do webhook inválida.");
  }

  // Checkout concluído: cria a conta (se ainda não existir) e o Supabase envia
  // o email de boas-vindas com o link para definir a palavra-passe. Assim quem
  // fechar o browser depois de pagar não fica sem acesso.
  // (O checkout do extra não cria conta: a conta já existe.)
  if (event.type === "checkout.session.completed" && event.data.object.mode === "subscription" && !event.data.object.metadata?.addon) {
    const result = await provisionFromCheckout(event.data.object.id, appOrigin(request));
    return json(200, { received: true, result });
  }

  if (event.type.startsWith("customer.subscription.")) {
    // Os eventos podem chegar fora de ordem: lê sempre o estado atual.
    const sub = await getStripe().subscriptions.retrieve(event.data.object.id);
    const admin = getAdmin();
    if (sub.metadata?.addon) {
      if (sub.metadata.addon === ADDON.id) await updateAddon(admin, sub);
      return json(200, { received: true });
    }
    const row = subscriptionRow(sub);

    const { data, error } = await admin
      .from("subscriptions")
      .update(row)
      .eq("stripe_subscription_id", sub.id)
      .select("user_id");
    if (error) throw error;

    // Ainda sem linha (conta criada depois do evento): usa o user_id guardado
    // nos metadados por api/register.js. Sem ele, o registo trata do resto.
    if (data.length === 0 && sub.metadata?.user_id) {
      const { error: upError } = await admin
        .from("subscriptions")
        .upsert({ user_id: sub.metadata.user_id, ...row }, { onConflict: "user_id" });
      if (upError) throw upError;
    }

    // Sem a subscrição principal, o extra também termina (deixa de ser cobrado).
    if (["canceled", "incomplete_expired"].includes(sub.status)) {
      const { data: rows } = await admin.from("subscriptions").select("addon_subscription_id, addon_status").eq("stripe_subscription_id", sub.id);
      const addon = rows?.[0];
      if (addon?.addon_subscription_id && !["canceled", "incomplete_expired"].includes(addon.addon_status)) {
        try {
          await getStripe().subscriptions.cancel(addon.addon_subscription_id);
        } catch (err) {
          console.error("webhook: cancelar extra", err.message);
        }
      }
    }
  }

  return json(200, { received: true });
});

async function updateAddon(admin, sub) {
  const row = subscriptionRow(sub);
  const fields = { addon_subscription_id: sub.id, addon_status: sub.status, addon_period_end: row.current_period_end, updated_at: row.updated_at };
  const { data, error } = await admin.from("subscriptions").update(fields).eq("addon_subscription_id", sub.id).select("user_id");
  if (error) throw error;
  // Primeiro evento deste extra: a conta vem nos metadados (api/addon.js).
  // Um extra antigo já terminado não substitui o atual.
  if (data.length || !sub.metadata.user_id || !["active", "trialing", "past_due", "incomplete"].includes(sub.status)) return;
  const { error: upError } = await admin.from("subscriptions").update(fields).eq("user_id", sub.metadata.user_id);
  if (upError) throw upError;
}
