// Planos mostrados na landing page. O valor cobrado é o do preço no Stripe
// (variável STRIPE_PRICE_<ID> no servidor); aqui fica só o texto a mostrar,
// por isso, se mudares o preço no Stripe, muda-o também aqui.
// Os preços são sem IVA; o IVA é acrescentado pelo Stripe (STRIPE_TAX_RATE_ID).
// Um plano com enabled: false não aparece nem pode ser subscrito.

// k() marca o texto para tradução (src/locales); é traduzido na landing page.
// (Sem importar i18n.js: este ficheiro também é usado pelo servidor, em api/.)
const k = (text) => text;

export const TRIAL_DAYS = 14;

export const PLANS = [
  {
    id: "mensal",
    enabled: true,
    name: k("Mensal"),
    amount: 11.98, // € sem IVA; o texto é formatado na língua escolhida (11,98 € / €11.98)
    period: k("/mês"),
    note: k("+ IVA · cancele quando quiser"),
    highlight: false,
  },
  {
    id: "anual",
    enabled: true,
    name: k("Anual"),
    amount: 115,
    period: k("/ano"),
    // 12 × 11,98 € = 143,76 €; 115 € é 20% menos (poupa 28,76 € por ano).
    note: k("+ IVA · equivale a {monthly}/mês"),
    saving: k("Poupa {saved} por ano face ao mensal"),
    monthly: 9.58, // 115 / 12
    saved: 28.76, // 12 × 11,98 − 115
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
