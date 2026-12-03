import { useState } from "react";
import { CreditCard, LogOut, RefreshCw } from "lucide-react";
import { api, isActive, isDemo, signOut, updatePassword } from "../lib/db.js";
import { go } from "../lib/router.js";
import { fmtDate } from "../lib/util.js";
import { Button, Field } from "../components/ui.jsx";
import { AuthShell } from "../components/Brand.jsx";
import { k, t } from "../lib/i18n.js";

// Estados da subscrição (chaves de tradução).
export const SUB_STATUS = {
  active: k("Ativa"),
  trialing: k("Período experimental"),
  past_due: k("Pagamento em atraso"),
  canceled: k("Cancelada"),
  unpaid: k("Por pagar"),
  incomplete: k("Incompleta"),
  incomplete_expired: k("Expirada"),
  paused: k("Em pausa"),
};
const subStatus = (status) => (SUB_STATUS[status] ? t(SUB_STATUS[status]) : status);

async function openBillingPortal(setMsg) {
  try {
    const { url } = await api("portal");
    window.location.href = url;
  } catch (e) {
    setMsg(e.message);
  }
}

/**
 * Definir a palavra-passe depois de um link enviado por email: recuperação
 * ou, com `welcome`, o convite de boas-vindas enviado depois de subscrever.
 */
export function SetPassword({ onDone, welcome = false }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  async function submit(e) {
    e.preventDefault();
    if (password.length < 8) return setMsg(t("A palavra-passe tem de ter pelo menos 8 caracteres."));
    setBusy(true);
    try {
      await updatePassword(password);
      onDone();
    } catch (err) {
      setMsg(t(err.message));
      setBusy(false);
    }
  }
  return (
    <AuthShell
      title={welcome ? t("Bem-vindo ao Carmaintrack") : t("Definir nova palavra-passe")}
      subtitle={welcome ? t("A sua subscrição está ativa. Escolha uma palavra-passe para entrar no painel.") : undefined}
    >
      <form onSubmit={submit} className="card space-y-4 p-5">
        <Field label={welcome ? t("Palavra-passe (mín. 8 caracteres)") : t("Nova palavra-passe (mín. 8 caracteres)")}>
          <input className="input" type="password" autoComplete="new-password" autoFocus value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        {msg && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{msg}</p>}
        <Button type="submit" disabled={busy} className="w-full">
          {t("Guardar e entrar")}
        </Button>
      </form>
    </AuthShell>
  );
}

/** Ecrã mostrado a quem tem login mas não tem subscrição ativa. */
export function SubscriptionRequired({ subscription, email, onRefresh }) {
  const [msg, setMsg] = useState("");
  const hasStripe = !!subscription?.stripe_customer_id;
  return (
    <AuthShell
      title={subscription ? t("A subscrição não está ativa") : t("Esta conta não tem subscrição")}
      subtitle={email}
    >
      <div className="card space-y-4 p-5 text-sm text-ink-2">
        {subscription && (
          <p>
            {t("Estado:")} <b className="text-ink">{subStatus(subscription.status)}</b>
          </p>
        )}
        <p>{t("Os seus dados ficam guardados. Para voltar a usar o painel e o portal dos clientes, renove a subscrição.")}</p>
        {msg && <p className="rounded-xl bg-danger/10 px-3 py-2 text-danger">{msg}</p>}
        {hasStripe && (
          <Button variant="ghost" className="w-full" onClick={() => openBillingPortal(setMsg)}>
            <CreditCard size={16} /> {t("Ver faturas e pagamentos")}
          </Button>
        )}
        <Button className="w-full" onClick={() => go("/#precos")}>
          {t("Subscrever de novo")}
        </Button>
        <p className="text-xs text-subtle">{t("Use o mesmo email ({email}) no pagamento para a subscrição ficar nesta conta.", { email })}</p>
        <div className="flex justify-between pt-2">
          <button onClick={onRefresh} className="flex items-center gap-1.5 text-muted hover:text-ink">
            <RefreshCw size={14} /> {t("Verificar de novo")}
          </button>
          <button onClick={() => signOut().then(() => go("/entrar"))} className="flex items-center gap-1.5 text-muted hover:text-ink">
            <LogOut size={14} /> {t("Sair")}
          </button>
        </div>
      </div>
    </AuthShell>
  );
}

/** Secção "Subscrição" em Personalizar. */
export function SubscriptionPanel({ subscription }) {
  const [msg, setMsg] = useState("");
  if (isDemo)
    return (
      <section className="card space-y-2 p-5">
        <h2 className="font-bold text-ink">{t("Subscrição")}</h2>
        <p className="text-sm text-muted">{t("Na demonstração não há subscrição. Os dados ficam só neste browser.")}</p>
      </section>
    );
  const s = subscription;
  return (
    <section className="card space-y-3 p-5">
      <h2 className="font-bold text-ink">{t("Subscrição")}</h2>
      <div className="grid gap-2 text-sm sm:grid-cols-2">
        <p className="text-muted">
          {t("Estado:")} <b className={isActive(s) ? "text-ok" : "text-danger"}>{subStatus(s?.status) || "—"}</b>
        </p>
        {s?.current_period_end && (
          <p className="text-muted">
            {s.cancel_at_period_end ? t("Termina a:") : s.status === "trialing" ? t("Experimental até:") : t("Próxima renovação:")}{" "}
            <b className="text-ink">{fmtDate(s.current_period_end)}</b>
          </p>
        )}
      </div>
      {msg && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{msg}</p>}
      {s?.stripe_customer_id ? (
        <Button variant="ghost" onClick={() => openBillingPortal(setMsg)}>
          <CreditCard size={16} /> {t("Gerir subscrição e faturas")}
        </Button>
      ) : (
        <p className="text-xs text-subtle">{t("Subscrição atribuída manualmente (sem pagamentos no Stripe).")}</p>
      )}
    </section>
  );
}
