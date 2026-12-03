// POST /api/addon (com sessão, só o dono) -> { url } da página de pagamento do
// Stripe para o extra "lembretes automáticos por SMS". É uma subscrição mensal
// à parte, no mesmo cliente do Stripe (as faturas e o cancelamento ficam no
// mesmo portal). O webhook (api/stripe-webhook.js) guarda o estado em
// subscriptions.addon_*.
import { ADDON } from "../src/config/plans.js";
import { HttpError, appOrigin, env, getAdmin, getStripe, handle, json, requestLang, stripeLocale, userFromRequest } from "./_lib.js";

const ACTIVE = ["active", "trialing", "past_due"];

export const POST = handle(async (request) => {
  if (!ADDON.enabled) throw new HttpError(404, "Este extra não está disponível.");
  const price = env("STRIPE_PRICE_LEMBRETES");
  if (!price) throw new Error("STRIPE_PRICE_LEMBRETES não está definida.");

  const user = await userFromRequest(request);
  const { data: sub, error } = await getAdmin()
    .from("subscriptions")
    .select("stripe_customer_id, status, addon_status")
    .eq("user_id", user.id)
    .maybeSingle();
  if (error) throw error;
  if (!sub) throw new HttpError(403, "Só o dono da oficina pode ativar extras.");
  if (!sub.stripe_customer_id || !ACTIVE.includes(sub.status)) throw new HttpError(402, "A subscrição não está ativa.");
  if (ACTIVE.includes(sub.addon_status)) throw new HttpError(409, "Os lembretes automáticos já estão ativos.");

  const origin = appOrigin(request);
  const metadata = { addon: ADDON.id, user_id: user.id };
  const session = await getStripe().checkout.sessions.create({
    mode: "subscription",
    customer: sub.stripe_customer_id,
    line_items: [{ price, quantity: 1, ...(env("STRIPE_TAX_RATE_ID") ? { tax_rates: [env("STRIPE_TAX_RATE_ID")] } : {}) }],
    success_url: `${origin}/app/personalizar?extra=ok#lembretes`,
    cancel_url: `${origin}/app/personalizar#lembretes`,
    locale: stripeLocale(requestLang(request)),
    metadata,
    subscription_data: { metadata },
  });
  return json(200, { url: session.url });
});
