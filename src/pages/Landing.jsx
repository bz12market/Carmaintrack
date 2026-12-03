import { useEffect, useState } from "react";
import {
  ArrowRight,
  Bell,
  Check,
  ChevronDown,
  ClipboardList,
  FileWarning,
  MessageCircle,
  MessageSquareOff,
  Palette,
  Printer,
  QrCode,
  ScanLine,
  Smartphone,
  Sticker,
  UserX,
  Users,
  Wrench,
  X,
} from "lucide-react";
import { api } from "../lib/db.js";
import { PLAN_FEATURES, TRIAL_DAYS, enabledPlans } from "../config/plans.js";
import Label, { LABEL_SIZES } from "../components/Label.jsx";
import { MARKETING_THEME, themeVars } from "../lib/theme.js";
import { Brand, GoLink } from "../components/Brand.jsx";
import { formatMoney, k, t, useLanguage } from "../lib/i18n.js";
import LanguageSelect from "../components/LanguageSelect.jsx";

const DEMO_TOKEN = "demo0000000000000000001a";

function Section({ id, eyebrow, title, intro, children, className = "" }) {
  return (
    <section id={id} className={`scroll-mt-20 px-4 py-16 sm:py-24 ${className}`}>
      <div className="mx-auto max-w-6xl">
        {(eyebrow || title) && (
          <div className="mx-auto mb-12 max-w-2xl text-center">
            {eyebrow && <p className="mb-3 text-xs font-bold tracking-[0.2em] text-brand uppercase">{eyebrow}</p>}
            {title && <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">{title}</h2>}
            {intro && <p className="mt-4 text-lg text-muted">{intro}</p>}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

function PrimaryCta({ children, onClick, className = "" }) {
  return (
    <button
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-2 rounded-2xl bg-brand px-6 py-3.5 font-bold text-on-brand shadow-lg shadow-brand/25 transition hover:brightness-110 ${className}`}
    >
      {children}
    </button>
  );
}

function SecondaryCta({ to, children }) {
  return (
    <GoLink
      to={to}
      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-line bg-ink/5 px-6 py-3.5 font-semibold text-ink hover:bg-ink/10"
    >
      {children}
    </GoLink>
  );
}

function PhoneFrame({ src, alt, className = "" }) {
  return (
    <div className={`rounded-[2.2rem] border-[6px] border-ink/85 bg-ink p-1 shadow-2xl shadow-ink/25 ${className}`}>
      <img src={src} alt={alt} className="w-full rounded-[1.7rem]" loading="lazy" />
    </div>
  );
}

// Etiqueta de exemplo, desenhada com o mesmo componente que a app imprime.
const SAMPLE = {
  vehicle: { plate: "AN-55-QZ", make: "Mercedes-Benz", model: "Classe A 180 d", year: 2021, public_token: DEMO_TOKEN },
  workshop: { name: "Oficina Auto Rápida", tagline: k("Histórico de revisões"), logo_url: "" },
  status: { nextKm: 87100, nextDate: "2027-04-15" },
};

function Checkout({ plan, label, className = "" }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function start() {
    setBusy(true);
    setError("");
    try {
      const { url } = await api("checkout", { plan: plan.id });
      window.location.href = url;
    } catch (e) {
      setError(e.message || t("Não foi possível abrir o pagamento."));
      setBusy(false);
    }
  }
  return (
    <div className={className}>
      <PrimaryCta onClick={start} className="w-full">
        {busy ? t("A abrir o pagamento…") : label}
      </PrimaryCta>
      {error && <p className="mt-2 text-center text-sm text-danger">{error}</p>}
    </div>
  );
}

const FAQ = [
  [k("Para que tipo de negócio é?"), k("Oficinas mecânicas, centros de mudança de óleo, centros auto e outros serviços de manutenção com clientes que voltam.")],
  [k("O cliente tem de instalar alguma aplicação?"), k("Não. Abre o histórico no navegador do telemóvel, pelo QR da etiqueta ou por um link enviado no WhatsApp.")],
  [
    k("Que impressora preciso para as etiquetas?"),
    k("Qualquer uma. Funciona com impressoras térmicas de etiquetas de 4\" (100 mm), Brother QL (62 mm), impressoras portáteis tipo Niimbot (50×30 ou 40×60 mm) ou com uma impressora normal em folhas A4 de autocolantes. Há tamanhos na horizontal e na vertical."),
  ],
  [k("A próxima revisão pode ser por quilómetros ou por data?"), k("Pelas duas: vence a que chegar primeiro. Os intervalos e os avisos ajustam-se nas definições.")],
  [k("Posso registar outros serviços além da mudança de óleo?"), k("Sim: filtros, travões, baterias, diagnósticos, peças e reparações, com observações para o cliente.")],
  [k("Há fidelização? Como cancelo?"), k("Não há fidelização. Cancela quando quiser na área \"Personalizar → Subscrição\" e mantém o acesso até ao fim do período pago.")],
  [k("O que acontece aos meus dados se cancelar?"), k("Ficam guardados. Se voltar a subscrever com o mesmo email, encontra tudo como deixou.")],
];

function Faq({ q, children }) {
  return (
    <details className="group rounded-2xl border border-line bg-ink/[0.03] px-5 py-4 open:bg-ink/[0.05]">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-ink">
        {q}
        <ChevronDown size={18} className="shrink-0 text-muted transition group-open:rotate-180" />
      </summary>
      <div className="mt-3 text-muted">{children}</div>
    </details>
  );
}

export default function Landing() {
  const lang = useLanguage();
  const plans = enabledPlans();
  const mainPlan = plans.find((p) => p.highlight) || plans[0];
  const trial = TRIAL_DAYS > 0 ? t("Experimentar {n} dias grátis", { n: TRIAL_DAYS }) : t("Subscrever");
  const scrollTo = (id) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
  const sample = { ...SAMPLE, workshop: { ...SAMPLE.workshop, tagline: t(SAMPLE.workshop.tagline) } };

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (hash) requestAnimationFrame(() => document.getElementById(hash)?.scrollIntoView());
  }, []);
  useEffect(() => {
    document.title = `Carmaintrack — ${t("Histórico digital e etiquetas QR para oficinas")}`;
  }, [lang]);

  return (
    <div className="min-h-dvh overflow-x-hidden bg-bg text-ink" style={themeVars(MARKETING_THEME)}>
      {/* Navegação */}
      <header className="sticky top-0 z-40 border-b border-line/60 bg-bg/80 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3 sm:gap-6">
          <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
          <nav className="hidden flex-1 gap-6 text-sm text-muted md:flex">
            {[
              ["como", t("Como funciona")],
              ["funcionalidades", t("Funcionalidades")],
              ["precos", t("Preços")],
              ["faq", t("Perguntas")],
            ].map(([id, l]) => (
              <button key={id} onClick={() => scrollTo(id)} className="hover:text-ink">
                {l}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-1 sm:gap-2">
            <LanguageSelect compact />
            <GoLink to="/entrar" className="px-2 py-2 text-sm font-semibold whitespace-nowrap text-ink-2 hover:text-ink sm:px-3">
              {t("Entrar")}
            </GoLink>
            <GoLink
              to="/demo"
              className="hidden rounded-xl bg-ink px-4 py-2 text-sm font-bold whitespace-nowrap text-bg hover:bg-ink/85 sm:inline-block"
            >
              {t("Ver demo")}
            </GoLink>
          </div>
        </div>
      </header>

      {/* Hero */}
      <section className="relative px-4 pt-14 pb-20 sm:pt-20">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-[600px] bg-[radial-gradient(ellipse_at_top,rgb(var(--brand-rgb)/0.2),transparent_60%)]" />
        <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.05fr_1fr]">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-semibold text-brand">
              <Wrench size={13} /> {t("Para oficinas e centros de mudança de óleo")}
            </p>
            <h1 className="text-4xl leading-[1.05] font-black tracking-tight text-ink sm:text-6xl">
              {t("O carro sai da oficina.")}{" "}
              <span className="bg-gradient-to-r from-brand to-accent bg-clip-text text-transparent">
                {t("A sua oficina fica com ele.")}
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg text-ink-2">
              {t("Registe cada revisão, cole uma etiqueta com QR no para-brisas e o cliente passa a ter no telemóvel o histórico do carro, a próxima revisão e o seu contacto. Sem papel e sem aplicações para instalar.")}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <PrimaryCta onClick={() => scrollTo("precos")}>
                {trial} <ArrowRight size={18} />
              </PrimaryCta>
              <SecondaryCta to="/demo">{t("Ver a demonstração")}</SecondaryCta>
            </div>
            <ul className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted">
              {[k("Sem fidelização"), k("Matrículas e km portugueses"), k("Funciona no telemóvel e no computador")].map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check size={15} className="text-brand" /> {t(item)}
                </li>
              ))}
            </ul>
          </div>
          <div className="relative">
            <img
              src="/screens/painel.jpg"
              alt={t("Painel da oficina no Carmaintrack")}
              className="w-full rounded-2xl border border-line shadow-2xl shadow-ink/20"
            />
            <PhoneFrame
              src="/screens/portal.jpg"
              alt={t("Histórico do carro no telemóvel do cliente")}
              className="absolute -bottom-10 -left-4 w-[34%] sm:-left-8"
            />
          </div>
        </div>
      </section>

      {/* Problema */}
      <Section
        eyebrow={t("O problema")}
        title={t("Fazer um bom trabalho já não chega para o cliente voltar")}
        intro={t("Depois da entrega, a informação dispersa-se e a sua oficina desaparece da memória do cliente.")}
        className="bg-ink/[0.02]"
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [FileWarning, k("O autocolante de papel"), k("Descola, apaga-se com o sol e quase ninguém o lê até ser tarde.")],
            [MessageSquareOff, k("Conversas no WhatsApp"), k("Servem para combinar, não para guardar o histórico de um carro.")],
            [UserX, k("A marca perde-se"), k("Na próxima revisão o cliente vai onde estiver mais perto, não onde foi bem servido.")],
            [ClipboardList, k("Tudo na cabeça do dono"), k("Cada pessoa anota à sua maneira e encontrar uma revisão antiga demora.")],
          ].map(([Icon, title, d]) => (
            <div key={title} className="rounded-2xl border border-line bg-surface p-5">
              <Icon className="text-danger" size={24} />
              <h3 className="mt-4 font-bold text-ink">{t(title)}</h3>
              <p className="mt-1.5 text-sm text-muted">{t(d)}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Como funciona */}
      <Section id="como" eyebrow={t("Como funciona")} title={t("Três passos, sem mudar a forma como trabalha")}>
        <div className="grid gap-6 md:grid-cols-3">
          {[
            [Wrench, k("Registe a revisão"), k("Matrícula, km, óleo, filtros e observações. A próxima revisão é calculada sozinha, por km e por data.")],
            [Printer, k("Cole a etiqueta"), k("Imprima a etiqueta com QR numa impressora de etiquetas ou em folhas A4 e cole-a no para-brisas.")],
            [Bell, k("O cliente volta"), k("Ele lê o QR e vê tudo no telemóvel. Quando a revisão se aproxima, envia-lhe um lembrete pelo WhatsApp.")],
          ].map(([Icon, title, d], i) => (
            <div key={title} className="relative rounded-3xl border border-line bg-gradient-to-b from-ink/[0.04] to-transparent p-6">
              <span className="absolute top-5 right-6 text-5xl font-black text-ink/5">{i + 1}</span>
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-brand to-accent">
                <Icon className="text-ink" size={22} />
              </span>
              <h3 className="mt-5 text-lg font-bold text-ink">{t(title)}</h3>
              <p className="mt-2 text-muted">{t(d)}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Etiqueta */}
      <Section className="bg-ink/[0.02]">
        <div className="grid items-center gap-12 lg:grid-cols-[1fr_auto]">
          <div>
            <p className="mb-3 text-xs font-bold tracking-[0.2em] text-brand uppercase">{t("A etiqueta")}</p>
            <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">{t("Cada carro sai com a sua etiqueta QR")}</h2>
            <p className="mt-4 text-lg text-muted">
              {t("Substitui o autocolante da mudança de óleo. Mostra a matrícula, a próxima revisão e o nome da sua oficina, e o QR abre o histórico completo.")}
            </p>
            <ul className="mt-6 space-y-3 text-ink-2">
              {[
                k("Impressoras térmicas de 4\" (100 mm), Brother QL, Niimbot ou folhas A4"),
                k("Na horizontal ou na vertical, a preto e branco para térmicas ou a cores"),
                k("Logótipo, cor e contactos da sua oficina"),
              ].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check size={18} className="mt-0.5 shrink-0 text-brand" /> {t(item)}
                </li>
              ))}
            </ul>
            <p className="mt-6 flex items-center gap-2 text-sm text-subtle">
              <ScanLine size={16} /> {t("Leia o QR com o telemóvel para ver um exemplo do histórico.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-5 lg:flex-nowrap">
            <div className="flex flex-col items-center gap-5">
              <Label {...sample} size={LABEL_SIZES[0]} mode="color" qrUrl={`${window.location.origin}/demo/v/${DEMO_TOKEN}`} />
              <Label {...sample} size={LABEL_SIZES[0]} mode="mono" qrUrl={`${window.location.origin}/demo/v/${DEMO_TOKEN}`} />
            </div>
            <Label
              {...sample}
              size={LABEL_SIZES.find((s) => s.id === "50x80")}
              mode="color"
              qrUrl={`${window.location.origin}/demo/v/${DEMO_TOKEN}`}
            />
          </div>
        </div>
      </Section>

      {/* Portal do cliente */}
      <Section>
        <div className="grid items-center gap-12 lg:grid-cols-2">
          <div className="order-2 flex justify-center gap-4 lg:order-1">
            <PhoneFrame src="/screens/portal.jpg" alt={t("Portal do cliente")} className="w-[46%] max-w-[260px]" />
            <PhoneFrame src="/screens/portal-historico.jpg" alt={t("Histórico de revisões no portal")} className="mt-12 w-[46%] max-w-[260px]" />
          </div>
          <div className="order-1 lg:order-2">
            <p className="mb-3 text-xs font-bold tracking-[0.2em] text-brand uppercase">{t("O que o cliente vê")}</p>
            <h2 className="text-3xl font-black tracking-tight text-ink sm:text-4xl">{t("A sua oficina, sempre no telemóvel do cliente")}</h2>
            <p className="mt-4 text-lg text-muted">
              {t("Um link ou um QR e pronto: abre no navegador, sem registos nem instalações.")}
            </p>
            <ul className="mt-6 space-y-3 text-ink-2">
              {[
                k("Quilometragem, estado e próxima revisão em destaque"),
                k("Óleo e filtros usados, com o histórico completo em linha do tempo"),
                k("Aviso quando a revisão está a chegar ou atrasada"),
                k("Botões para marcar pelo WhatsApp ou ligar para a oficina"),
              ].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check size={18} className="mt-0.5 shrink-0 text-brand" /> {t(item)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* Funcionalidades */}
      <Section id="funcionalidades" eyebrow={t("Tudo num só sítio")} title={t("Mais do que um histórico")} className="bg-ink/[0.02]">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            [Users, k("Clientes e veículos"), k("Procure por matrícula, nome ou telefone e encontre tudo num instante.")],
            [Wrench, k("Histórico de serviços"), k("Óleo, filtros, peças, reparações e observações de cada visita.")],
            [Bell, k("Lembretes"), k("Veja quem está em atraso ou quase a chegar e envie o lembrete num clique.")],
            [MessageCircle, k("WhatsApp"), k("Mensagens já escritas, com o link do histórico do carro.")],
            [Sticker, k("Etiquetas QR"), k("Vários tamanhos, térmica ou a cores, em rolo ou folha A4.")],
            [QrCode, k("Portal do cliente"), k("Uma página por carro, com a marca e os contactos da oficina.")],
            [Palette, k("A sua marca"), k("Logótipo, cor principal, telefone, WhatsApp e morada.")],
            [Smartphone, k("Telemóvel e computador"), k("Use no balcão, na oficina ou em casa, no aparelho que já tem.")],
          ].map(([Icon, title, d]) => (
            <div key={title} className="rounded-2xl border border-line bg-surface p-5">
              <Icon className="text-brand" size={22} />
              <h3 className="mt-3 font-bold text-ink">{t(title)}</h3>
              <p className="mt-1 text-sm text-muted">{t(d)}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* Comparação */}
      <Section eyebrow={t("A diferença")} title={t("Papel e WhatsApp resolvem metade. O Carmaintrack junta tudo.")}>
        <div className="mx-auto grid max-w-4xl gap-4 md:grid-cols-2">
          <div className="rounded-3xl border border-line bg-surface p-6">
            <h3 className="font-bold text-ink-2">{t("Como é hoje")}</h3>
            <ul className="mt-4 space-y-3 text-muted">
              {[k("O autocolante perde-se ou fica ilegível"), k("O histórico está espalhado em conversas e cadernos"), k("Depende da memória do cliente"), k("A oficina desaparece depois da entrega")].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <X size={18} className="mt-0.5 shrink-0 text-danger" /> {t(item)}
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-3xl border border-brand/40 bg-gradient-to-b from-brand/10 to-surface p-6">
            <h3 className="font-bold text-ink">{t("Com o Carmaintrack")}</h3>
            <ul className="mt-4 space-y-3 text-ink-2">
              {[k("Etiqueta com QR que leva ao histórico"), k("Tudo guardado por veículo e fácil de encontrar"), k("Próxima revisão visível e lembretes"), k("A sua marca e contactos sempre à mão do cliente")].map((item) => (
                <li key={item} className="flex gap-2.5">
                  <Check size={18} className="mt-0.5 shrink-0 text-brand" /> {t(item)}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Section>

      {/* Preços */}
      <Section
        id="precos"
        eyebrow={t("Preços")}
        title={t("Um preço simples, sem surpresas")}
        intro={TRIAL_DAYS > 0 ? t("Experimente {n} dias sem pagar. Se não gostar, cancela antes e não paga nada.", { n: TRIAL_DAYS }) : undefined}
        className="bg-ink/[0.02]"
      >
        <div className={`mx-auto grid max-w-3xl gap-6 ${plans.length > 1 ? "md:grid-cols-2" : "max-w-md"}`}>
          {plans.map((plan) => (
            <div
              key={plan.id}
              className={`relative rounded-3xl border p-7 ${
                plan === mainPlan ? "border-brand/50 bg-gradient-to-b from-brand/10 to-surface shadow-xl shadow-brand/10" : "border-line bg-surface"
              }`}
            >
              {plan.badge && plans.length > 1 && (
                <span className="absolute -top-3 left-7 rounded-full bg-accent px-3 py-1 text-xs font-bold text-on-accent">{t(plan.badge)}</span>
              )}
              <h3 className="text-lg font-bold text-ink">{t(plan.name)}</h3>
              <p className="mt-4 flex items-end gap-1">
                <span className="text-5xl font-black text-ink">{formatMoney(plan.amount)}</span>
                <span className="mb-1.5 text-muted">{t(plan.period)}</span>
              </p>
              <p className="mt-1 text-sm text-subtle">{t(plan.note, { monthly: plan.monthly != null && formatMoney(plan.monthly) })}</p>
              {plan.saving && (
                <p className="mt-1 text-sm font-semibold text-brand">{t(plan.saving, { saved: plan.saved != null && formatMoney(plan.saved) })}</p>
              )}
              <ul className="mt-6 space-y-2.5 text-ink-2">
                {PLAN_FEATURES.map((f) => (
                  <li key={f} className="flex gap-2.5">
                    <Check size={18} className="mt-0.5 shrink-0 text-brand" /> {t(f)}
                  </li>
                ))}
              </ul>
              <Checkout plan={plan} label={trial} className="mt-7" />
            </div>
          ))}
        </div>
        <p className="mt-6 text-center text-sm text-subtle">
          {t("Pagamento seguro com cartão ou débito direto SEPA através do Stripe. A conta é criada logo a seguir ao pagamento.")}
        </p>
      </Section>

      {/* FAQ */}
      <Section id="faq" eyebrow={t("Perguntas frequentes")} title={t("Antes de começar")}>
        <div className="mx-auto max-w-3xl space-y-3">
          {FAQ.map(([q, a]) => (
            <Faq key={q} q={t(q)}>
              {t(a)}
            </Faq>
          ))}
        </div>
      </Section>

      {/* CTA final */}
      <section className="px-4 pb-24">
        <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] bg-ink p-10 text-center sm:p-14">
          <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-accent/30 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-brand/40 blur-3xl" />
          <h2 className="relative text-3xl font-black tracking-tight text-bg sm:text-4xl">{t("Transforme a próxima revisão no primeiro histórico digital")}</h2>
          <p className="relative mx-auto mt-4 max-w-xl text-lg text-bg/75">{t("Comece hoje. Em cinco minutos tem a oficina configurada e a primeira etiqueta impressa.")}</p>
          <div className="relative mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <button
              onClick={() => scrollTo("precos")}
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-accent px-6 py-3.5 font-bold text-on-accent hover:brightness-105"
            >
              {trial} <ArrowRight size={18} />
            </button>
            <GoLink
              to="/demo"
              className="inline-flex items-center justify-center gap-2 rounded-2xl border border-bg/25 px-6 py-3.5 font-semibold text-bg hover:bg-bg/10"
            >
              {t("Ver a demonstração")}
            </GoLink>
          </div>
        </div>
      </section>

      <footer className="border-t border-line/60 px-4 py-10">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 text-sm text-subtle sm:flex-row">
          <Brand size={28} onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
          <div className="flex gap-5">
            <GoLink to="/demo" className="hover:text-ink">
              {t("Demonstração")}
            </GoLink>
            <GoLink to="/entrar" className="hover:text-ink">
              {t("Entrar")}
            </GoLink>
            <button onClick={() => scrollTo("precos")} className="hover:text-ink">
              {t("Preços")}
            </button>
          </div>
          <p>© {new Date().getFullYear()} Carmaintrack</p>
        </div>
      </footer>
    </div>
  );
}
