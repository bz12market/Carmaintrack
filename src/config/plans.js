// Planos mostrados na landing page. O valor cobrado é o do preço no Stripe
// (variável STRIPE_PRICE_<ID> no servidor); aqui fica só o texto a mostrar,
// por isso, se mudares o preço no Stripe, muda-o também aqui.
// Os preços são sem IVA; o IVA é acrescentado pelo Stripe (STRIPE_TAX_RATE_ID).
// Um plano com enabled: false não aparece nem pode ser subscrito.

// k() marca o texto para tradução (src/locales); é traduzido na landing page.
// (Sem importar i18n.js: este ficheiro também é usado pelo servidor, em api/.)
const k = (text) => text;

export const TRIAL_DAYS = 5;

export const PLANS = [
  {
    id: "mensal",
    enabled: true,
    name: k("Mensal"),
    amount: 7.9, // € sem IVA; o texto é formatado na língua escolhida (7,90 € / €7.90)
    period: k("/mês"),
    note: k("+ IVA · cancele quando quiser"),
    highlight: false,
  },
  {
    id: "anual",
    enabled: true,
    name: k("Anual"),
    amount: 75,
    period: k("/ano"),
    // 12 × 7,90 € = 94,80 €; 75 € é cerca de 21% menos (poupa 19,80 € por ano).
    note: k("+ IVA · equivale a {monthly}/mês"),
    saving: k("Poupa {saved} por ano face ao mensal"),
    monthly: 6.25, // 75 / 12
    saved: 19.8, // 12 × 7,90 − 75
    badge: k("Poupe 20%"),
    highlight: true,
  },
];

export const PLAN_FEATURES = [
  k("Veículos e clientes ilimitados"),
  k("Histórico digital com a sua marca"),
  k("Etiquetas QR para o para-brisas"),
  k("Lembretes de revisão por WhatsApp"),
  k("Portal do cliente sem instalar nada"),
  k("Atualizações incluídas"),
];

export const enabledPlans = () => PLANS.filter((p) => p.enabled);

// Extra pago: lembretes automáticos por SMS (api/addon.js, api/cron.js).
// O valor cobrado é o do preço no Stripe (variável STRIPE_PRICE_LEMBRETES,
// mensal); aqui fica o texto a mostrar e o limite de SMS por mês.
// Cada SMS custa à volta de 0,05-0,07 € (Twilio, Portugal): ajusta o preço e o
// limite ao custo real.
export const ADDON = {
  id: "lembretes",
  enabled: true,
  amount: 4.9, // € sem IVA, por mês
  sms: 50, // partes de SMS incluídas por mês e por oficina
};
