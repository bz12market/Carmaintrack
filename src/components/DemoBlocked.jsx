import { useEffect } from "react";
import { Eye, X } from "lucide-react";
import { Button } from "./ui.jsx";
import { SubscribeButton } from "./DemoGuide.jsx";
import { t } from "../lib/i18n.js";

/**
 * Aviso da demo quando se tenta guardar ou apagar. Fica por cima do formulário
 * aberto (que não perde o que foi escrito) e só fecha este aviso.
 */
export default function DemoBlocked({ onClose }) {
  useEffect(() => {
    // Captura o Escape antes do formulário que está por baixo.
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => e.target === e.currentTarget && onClose()}
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-blocked-title"
    >
      <div className="relative w-full max-w-md rounded-3xl border border-line bg-surface p-6 text-center shadow-2xl">
        <button onClick={onClose} className="absolute top-3 right-3 rounded-lg p-1.5 text-muted hover:bg-ink/10" aria-label={t("Fechar")}>
          <X size={20} />
        </button>
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-brand/15 text-brand">
          <Eye size={28} />
        </div>
        <h2 id="demo-blocked-title" className="text-xl font-bold text-ink">
          {t("Isto é só uma demonstração")}
        </h2>
        <p className="mt-2 text-sm text-muted">
          {t("Pode abrir e explorar tudo, mas na demonstração não é possível guardar nem apagar registos. Subscreva para começar a usar com os seus clientes e veículos.")}
        </p>
        <div className="mt-6 flex flex-col gap-2">
          <SubscribeButton large />
          <Button variant="ghost" onClick={onClose}>
            {t("Continuar a explorar")}
          </Button>
        </div>
      </div>
    </div>
  );
}
