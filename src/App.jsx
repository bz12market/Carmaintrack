import { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2 } from "lucide-react";
import * as db from "./lib/db.js";
import { go, setArea, usePath } from "./lib/router.js";
import { StoreContext } from "./lib/store.js";
import { vehicleStatus } from "./lib/util.js";
import { applyTheme, normalizeTheme } from "./lib/theme.js";
import Layout from "./components/Layout.jsx";
import DemoBlocked from "./components/DemoBlocked.jsx";
import { ClientForm, RecordForm, ServiceForm } from "./components/forms.jsx";
import Login from "./pages/Login.jsx";
import Portal from "./pages/Portal.jsx";
import Dashboard from "./pages/Dashboard.jsx";
import Vehicles from "./pages/Vehicles.jsx";
import Clients from "./pages/Clients.jsx";
import ClientDetail from "./pages/ClientDetail.jsx";
import VehicleDetail from "./pages/VehicleDetail.jsx";
import Reminders from "./pages/Reminders.jsx";
import Cards from "./pages/Cards.jsx";
import Settings from "./pages/Settings.jsx";
import Contact from "./pages/Contact.jsx";
import Landing from "./pages/Landing.jsx";
import Register from "./pages/Register.jsx";
import { SetPassword, SubscriptionRequired } from "./pages/Account.jsx";
import { t, useLanguage } from "./lib/i18n.js";

const PORTAL = /^\/v\/([A-Za-z0-9]+)\/?$/;

// Zonas da app:
//   /              landing page (pública)
//   /entrar        login            /registo   criar conta depois do pagamento
//   /app/...       painel da oficina (login + subscrição ativa)
//   /demo/...      demonstração com dados de exemplo, sem login
//   /v/<código>    portal público do cliente (e /demo/v/<código> na demo)

export default function App() {
  const url = usePath();
  const path = url.split("?")[0];

  if (path === "/demo" || path.startsWith("/demo/")) {
    db.setDemo(true);
    setArea("/demo", "/demo");
    const inner = path.slice("/demo".length) || "/";
    const portal = inner.match(PORTAL);
    if (portal) return <Portal token={portal[1]} />;
    return <AdminApp key="demo" path={inner} url={url} />;
  }

  db.setDemo(false);
  if (path === "/app" || path.startsWith("/app/")) {
    setArea("/app", "");
    return <AdminApp key="app" path={path.slice("/app".length) || "/"} url={url} />;
  }

  setArea("", "");
  const portal = path.match(PORTAL);
  if (portal) return <Portal token={portal[1]} />;
  if (path === "/entrar") return <Login />;
  if (path === "/registo") return <Register />;
  return <Landing />;
}

function Spinner() {
  return (
    <div className="flex min-h-dvh items-center justify-center">
      <Loader2 className="animate-spin text-subtle" size={32} />
    </div>
  );
}

function AdminApp({ path, url }) {
  const [session, setSession] = useState(undefined);
  // "recovery" ou "invite" quando se chega por um link de email que pede a palavra-passe.
  const [recovery, setRecovery] = useState(db.passwordLinkType);
  const [subscription, setSubscription] = useState(undefined);
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [modal, setModal] = useState(null); // { type: "record" | "service", ... }

  useEffect(() => {
    db.getSession().then(setSession);
    return db.onAuthChange((s, event) => {
      setSession(s);
      // Link "esqueci-me da palavra-passe" do email: pede a nova palavra-passe.
      if (event === "PASSWORD_RECOVERY") setRecovery("recovery");
    });
  }, []);

  const refresh = useCallback(async () => {
    try {
      const sub = await db.getSubscription();
      setSubscription(sub);
      // Sem subscrição ativa a base de dados recusa o acesso (RLS).
      if (db.isActive(sub)) setData(await db.loadAll());
      setError("");
    } catch (e) {
      setError(e.message || String(e));
    }
  }, []);

  // Na demo nada se grava: em vez disso aparece o convite para subscrever.
  const [demoBlocked, setDemoBlocked] = useState(false);
  /** true (e mostra o aviso) se estiver na demo. Usar antes de gravar, apagar ou pedir confirmação. */
  const demoGuard = useCallback(() => {
    if (!db.isDemo) return false;
    setDemoBlocked(true);
    return true;
  }, []);

  // A língua escolhida segue para a conta (emails do Supabase na mesma língua).
  const lang = useLanguage();
  const savedLang = session?.user?.user_metadata?.lang;
  useEffect(() => {
    if (session?.user?.id && savedLang !== lang) db.saveUserLanguage(lang);
  }, [session?.user?.id, savedLang, lang]);

  const userId = session?.user?.id || (session ? "demo" : null);
  useEffect(() => {
    if (userId) refresh();
    else {
      setData(null);
      setSubscription(undefined);
    }
  }, [userId, refresh]);

  useEffect(() => {
    if (data?.workshop) applyTheme(normalizeTheme(data.workshop.theme, data.workshop.primary_color));
  }, [data?.workshop?.theme, data?.workshop?.primary_color]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useCallback(async (table, row) => {
    if (demoGuard()) throw new db.DemoReadOnlyError();
    const saved = await db.saveRow(table, row);
    setData((d) => {
      if (table === "workshops") return { ...d, workshop: saved };
      const list = d[table];
      const exists = list.some((r) => r.id === saved.id);
      return { ...d, [table]: exists ? list.map((r) => (r.id === saved.id ? saved : r)) : [...list, saved] };
    });
    return saved;
  }, [demoGuard]);

  const remove = useCallback(async (table, id) => {
    if (demoGuard()) throw new db.DemoReadOnlyError();
    await db.removeRow(table, id);
    setData((d) => {
      const next = { ...d, [table]: d[table].filter((r) => r.id !== id) };
      if (table === "vehicles") next.services = d.services.filter((s) => s.vehicle_id !== id);
      if (table === "clients")
        next.vehicles = d.vehicles.map((v) => (v.client_id === id ? { ...v, client_id: null } : v));
      return next;
    });
  }, [demoGuard]);

  // Lembrete enviado à mão (WhatsApp): fica registado para toda a equipa.
  const logReminder = useCallback(async (vehicle, st) => {
    if (db.isDemo) return; // a demo não guarda nada
    const row = await db.logReminder(vehicle, st);
    if (row) setData((d) => ({ ...d, reminders: [...(d.reminders || []), row] }));
  }, []);

  // Estado de cada veículo, calculado uma vez por alteração dos dados.
  const statuses = useMemo(() => {
    if (!data) return {};
    return Object.fromEntries(data.vehicles.map((v) => [v.id, vehicleStatus(v, data.services, data.workshop)]));
  }, [data]);

  const store = useMemo(
    () => ({
      data,
      statuses,
      subscription,
      save,
      remove,
      demoGuard,
      refresh,
      logReminder,
      clientOf: (v) => data?.clients.find((c) => c.id === v?.client_id),
      openRecord: (vehicle, clientId) => setModal({ type: "record", vehicle, clientId }),
      openClient: (client) => setModal({ type: "client", client }),
      openService: (vehicleId, service) => setModal({ type: "service", vehicleId, service }),
    }),
    [data, statuses, subscription, save, remove, demoGuard, refresh, logReminder]
  );

  if (session === undefined) return <Spinner />;
  if (!session) return <Login />;
  if (recovery) return <SetPassword welcome={recovery === "invite"} team={session?.user?.user_metadata?.team_workshop} onDone={() => setRecovery(null)} />;
  if (error)
    return (
      <div className="mx-auto max-w-md p-6 pt-24 text-center">
        <p className="font-semibold text-danger">{t("Não foi possível carregar os dados.")}</p>
        <p className="mt-2 text-sm text-muted">{error}</p>
        <p className="mt-2 text-sm text-subtle">{t("Confirma que correste o supabase/schema.sql no teu projeto.")}</p>
        <button className="mt-6 mr-4 text-sm text-muted underline" onClick={() => db.signOut().then(() => go("/entrar"))}>
          {t("Sair")}
        </button>
        <button className="mt-6 text-sm text-brand underline" onClick={refresh}>
          {t("Tentar de novo")}
        </button>
      </div>
    );
  if (subscription === undefined) return <Spinner />;
  if (!db.isActive(subscription))
    return <SubscriptionRequired subscription={subscription} email={session.user?.email} onRefresh={refresh} />;
  if (!data) return <Spinner />;

  const vehicleMatch = path.match(/^\/veiculos\/([^/]+)$/);
  const clientMatch = path.match(/^\/clientes\/([^/]+)$/);
  let page;
  if (vehicleMatch) page = <VehicleDetail key={url} id={vehicleMatch[1]} />;
  else if (path === "/veiculos") page = <Vehicles />;
  else if (clientMatch) page = <ClientDetail key={url} id={clientMatch[1]} />;
  else if (path === "/clientes") page = <Clients />;
  else if (path === "/lembretes") page = <Reminders />;
  else if (path === "/cartoes") page = <Cards key={url} />;
  else if (path === "/personalizar") page = <Settings />;
  else if (path === "/contacto") page = <Contact email={session.user?.email} />;
  else page = <Dashboard />;

  const close = () => setModal(null);

  return (
    <StoreContext.Provider value={store}>
      <Layout path={path} email={session.user?.email}>
        {page}
      </Layout>
      {modal?.type === "record" && <RecordForm vehicle={modal.vehicle} clientId={modal.clientId} onClose={close} />}
      {modal?.type === "client" && <ClientForm client={modal.client} onClose={close} />}
      {modal?.type === "service" && (
        <ServiceForm vehicleId={modal.vehicleId} service={modal.service} onClose={close} />
      )}
      {demoBlocked && <DemoBlocked onClose={() => setDemoBlocked(false)} />}
    </StoreContext.Provider>
  );
}
