import { useEffect, useState } from "react";
import { Loader2, Mail, Trash2, UserPlus, Users } from "lucide-react";
import { useStore } from "../lib/store.js";
import { teamAction } from "../lib/db.js";
import { Button } from "./ui.jsx";
import { t, tn } from "../lib/i18n.js";

/**
 * Personalizar → Equipa: cada pessoa da oficina com o seu login.
 * Só o dono convida e retira pessoas (api/team.js); os outros veem a lista.
 * Não usa <form>: está dentro do formulário de Personalizar.
 */
export default function TeamSection() {
  const { demoGuard } = useStore();
  const [team, setTeam] = useState(null);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null); // { ok, text }

  useEffect(() => {
    teamAction("list")
      .then(setTeam)
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, []);

  async function invite() {
    if (demoGuard()) return;
    const clean = email.trim();
    if (!clean) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await teamAction("invite", { email: clean });
      setTeam((tm) => ({ ...tm, members: res.members }));
      setEmail("");
      setMsg({
        ok: true,
        text: res.existing
          ? t("{email} já tinha conta e passou a fazer parte da equipa.", { email: clean })
          : t("Convite enviado para {email}. A pessoa recebe um email para escolher a palavra-passe.", { email: clean }),
      });
    } catch (e) {
      if (!e.demo) setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  }

  async function remove(m) {
    if (demoGuard()) return;
    if (!confirm(t("Retirar {email} da equipa? A pessoa deixa de conseguir entrar.", { email: m.email }))) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await teamAction("remove", { user_id: m.user_id });
      setTeam((tm) => ({ ...tm, members: res.members }));
    } catch (e) {
      if (!e.demo) setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  }

  const full = team && team.members.length >= team.max;

  return (
    <section id="equipa" className="card scroll-mt-20 space-y-4 p-5">
      <div>
        <h2 className="flex items-center gap-2 font-bold text-ink">
          <Users size={18} className="text-brand" /> {t("Equipa")}
        </h2>
        <p className="text-sm text-muted">
          {t("Cada pessoa da oficina (mecânicos, balcão) entra com o seu email e a sua palavra-passe. Todos veem e registam os mesmos clientes, veículos e serviços.")}
        </p>
      </div>

      {!team ? (
        !msg && <Loader2 size={20} className="animate-spin text-brand" />
      ) : (
        <>
          <ul className="divide-y divide-line rounded-xl border border-line">
            {team.members.map((m) => (
              <li key={m.user_id} className="flex items-center gap-3 px-3 py-2.5">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-ink">{m.email}</p>
                  <p className="text-xs text-subtle">
                    {m.role === "owner" ? t("Dono da oficina") : m.pending ? t("Convite enviado, ainda não entrou") : t("Equipa")}
                  </p>
                </div>
                {team.isOwner && m.role !== "owner" && (
                  <button
                    type="button"
                    onClick={() => remove(m)}
                    disabled={busy}
                    className="rounded-lg p-2 text-subtle hover:bg-danger/10 hover:text-danger"
                    aria-label={t("Retirar {email} da equipa", { email: m.email })}
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>

          {team.isOwner ? (
            full ? (
              <p className="text-xs text-subtle">{tn(team.max, "A equipa pode ter até {n} pessoa.", "A equipa pode ter até {n} pessoas.")}</p>
            ) : (
              <div className="flex flex-col gap-2 sm:flex-row">
                <label className="relative flex-1">
                  <Mail size={16} className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-subtle" />
                  <input
                    type="email"
                    className="input !pl-9"
                    placeholder={t("email@da-pessoa.pt")}
                    aria-label={t("Email da pessoa a convidar")}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault(); // não submete o formulário de Personalizar
                        invite();
                      }
                    }}
                  />
                </label>
                <Button type="button" onClick={invite} disabled={busy || !email.trim()}>
                  {busy ? <Loader2 size={16} className="animate-spin" /> : <UserPlus size={16} />} {t("Convidar")}
                </Button>
              </div>
            )
          ) : (
            <p className="text-xs text-subtle">{t("Só o dono da oficina pode convidar ou retirar pessoas.")}</p>
          )}
        </>
      )}
      {msg && <p className={`rounded-xl px-3 py-2 text-sm ${msg.ok ? "bg-ok/10 text-ok" : "bg-danger/10 text-danger"}`}>{msg.text}</p>}
    </section>
  );
}
