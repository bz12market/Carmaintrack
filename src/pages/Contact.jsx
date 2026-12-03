import { useEffect, useState } from "react";
import { AlertTriangle, Bug, CheckCircle2, Heart, Lightbulb, Loader2, Mail, MessageCircle, Send } from "lucide-react";
import { useStore } from "../lib/store.js";
import { listFeedback, sendFeedback } from "../lib/db.js";
import { fmtDate } from "../lib/util.js";
import { Button } from "../components/ui.jsx";
import { k, t } from "../lib/i18n.js";

// Tipos de mensagem (os mesmos de api/feedback.js e da tabela feedback).
const KINDS = [
  { id: "sugestao", label: k("Sugestão"), icon: Lightbulb, hint: k("Que função lhe faz falta? O que tornaria o seu dia a dia mais fácil?") },
  { id: "problema", label: k("Problema / erro"), icon: Bug, hint: k("O que estava a fazer, o que esperava que acontecesse e o que aconteceu?") },
  { id: "reclamacao", label: k("Reclamação"), icon: AlertTriangle, hint: k("Conte-nos o que correu mal. Vamos analisar e responder-lhe.") },
  { id: "elogio", label: k("Elogio"), icon: Heart, hint: k("O que está a correr bem? Ficamos contentes por saber.") },
  { id: "outro", label: k("Outro assunto"), icon: MessageCircle, hint: k("Escreva a sua mensagem.") },
];

const STATUS = {
  nova: { label: k("Enviada"), cls: "bg-ink/10 text-muted" },
  lida: { label: k("Lida"), cls: "bg-info/10 text-info" },
  respondida: { label: k("Respondida"), cls: "bg-ok/10 text-ok" },
  resolvida: { label: k("Resolvida"), cls: "bg-ok/10 text-ok" },
};

const SUPPORT_EMAIL = (import.meta.env.VITE_SUPPORT_EMAIL || "").trim();
const MAX = 5000;

/** Ajuda e contacto: sugestões, problemas, reclamações... para a equipa do Carmaintrack. */
export default function Contact({ email }) {
  const { demoGuard } = useStore();
  const [kind, setKind] = useState("sugestao");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [sent, setSent] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    listFeedback()
      .then(setHistory)
      .catch(() => {});
  }, []);

  async function submit(e) {
    e.preventDefault();
    if (demoGuard()) return;
    if (message.trim().length < 5) return setErr(t("Escreva a sua mensagem."));
    setBusy(true);
    setErr("");
    try {
      const item = await sendFeedback(kind, message.trim());
      setHistory((h) => [item, ...h]);
      setMessage("");
      setSent(true);
    } catch (e2) {
      if (!e2.demo) setErr(e2.message || String(e2));
    }
    setBusy(false);
  }

  const current = KINDS.find((x) => x.id === kind);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <section className="card space-y-5 p-5">
        <div>
          <h2 className="text-lg font-bold text-ink">{t("Fale connosco")}</h2>
          <p className="text-sm text-muted">
            {t("Tem uma sugestão, encontrou um problema ou quer fazer uma reclamação? Escreva-nos. Lemos todas as mensagens e respondemos para {email}.", {
              email,
            })}
          </p>
        </div>

        {sent ? (
          <div className="space-y-3 rounded-2xl bg-ok/10 p-5 text-center">
            <CheckCircle2 size={36} className="mx-auto text-ok" />
            <p className="font-bold text-ink">{t("Obrigado! Recebemos a sua mensagem.")}</p>
            <p className="text-sm text-muted">{t("Se precisar de resposta, respondemos por email assim que possível.")}</p>
            <Button variant="ghost" onClick={() => setSent(false)}>
              {t("Enviar outra mensagem")}
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <div>
              <p className="label">{t("Assunto")}</p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={t("Assunto")}>
                {KINDS.map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="radio"
                    aria-checked={kind === id}
                    onClick={() => setKind(id)}
                    className={`flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center text-xs font-semibold transition ${
                      kind === id ? "border-brand bg-brand/10 text-ink" : "border-line text-muted hover:border-brand/50"
                    }`}
                  >
                    <Icon size={18} className={kind === id ? "text-brand" : ""} />
                    {t(label)}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="label">{t("Mensagem")}</span>
              <textarea
                className="input min-h-40"
                value={message}
                maxLength={MAX}
                placeholder={t(current.hint)}
                onChange={(e) => setMessage(e.target.value)}
              />
              <span className="mt-1 block text-right text-xs text-subtle">
                {message.length} / {MAX}
              </span>
            </label>
            {err && <p className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">{err}</p>}
            <div className="flex justify-end">
              <Button type="submit" disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />} {t("Enviar mensagem")}
              </Button>
            </div>
          </form>
        )}

        {SUPPORT_EMAIL && (
          <p className="flex items-center gap-2 border-t border-line pt-4 text-sm text-muted">
            <Mail size={15} /> {t("Prefere email? Escreva para")}{" "}
            <a className="font-semibold text-brand underline" href={`mailto:${SUPPORT_EMAIL}`}>
              {SUPPORT_EMAIL}
            </a>
          </p>
        )}
      </section>

      {history.length > 0 && (
        <section className="card space-y-3 p-5">
          <h2 className="font-bold text-ink">{t("As suas mensagens")}</h2>
          <ul className="divide-y divide-line">
            {history.map((m) => {
              const kd = KINDS.find((x) => x.id === m.kind) || KINDS[4];
              const st = STATUS[m.status] || STATUS.nova;
              return (
                <li key={m.id} className="space-y-1 py-3">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="font-semibold text-ink">{t(kd.label)}</span>
                    <span className="text-subtle">{fmtDate(m.created_at)}</span>
                    <span className={`rounded-full px-2 py-0.5 font-semibold ${st.cls}`}>{t(st.label)}</span>
                  </div>
                  <p className="line-clamp-3 text-sm whitespace-pre-wrap text-muted">{m.message}</p>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
