import { useState } from "react";
import toast, { type Toast } from "react-hot-toast";
import { AlertTriangle, Loader2, X } from "lucide-react";

type UrgentToastProps = {
  t: Toast;
  title: string;
  description?: string;
  /** Resolves when the server recorded it; rejects with a message. */
  onAcknowledge?: () => Promise<void>;
};

const UrgentToastCard = ({ t, title, description, onAcknowledge }: UrgentToastProps) => {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const ack = async () => {
    if (!onAcknowledge) return;
    setBusy(true);
    setError("");
    try {
      await onAcknowledge();
      toast.dismiss(t.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not acknowledge");
      setBusy(false);
    }
  };

  return (
    <div
      role="alert"
      className={`w-[360px] max-w-[92vw] bg-white rounded-xl border border-urgent/30 shadow-lg p-4 transition-opacity ${t.visible ? "opacity-100" : "opacity-0"}`}
    >
      <div className="flex items-start gap-3">
        <div className="w-9 h-9 rounded-xl bg-urgent-light text-urgent flex items-center justify-center shrink-0">
          <AlertTriangle size={17} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-xs font-bold uppercase tracking-wide text-urgent">Urgent</p>
          <p className="text-sm font-semibold text-ink mt-0.5">{title}</p>
          {description && <p className="text-xs text-ink-3 mt-1 line-clamp-4">{description}</p>}
          {error && <p className="text-xs text-urgent mt-1">{error}</p>}
          {onAcknowledge && (
            <button
              type="button"
              disabled={busy}
              onClick={ack}
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border bg-urgent text-white border-urgent hover:bg-urgent-dark disabled:opacity-60"
            >
              {busy && <Loader2 size={12} className="animate-spin" />}
              Acknowledge
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Close"
          onClick={() => toast.dismiss(t.id)}
          className="p-1 rounded-lg text-ink-4 hover:text-ink hover:bg-bg"
        >
          <X size={16} />
        </button>
      </div>
    </div>
  );
};

/** Urgent live notice: stays until closed or acknowledged. */
export const showUrgentToast = (
  id: string,
  props: Omit<UrgentToastProps, "t">,
) =>
  toast.custom((t) => <UrgentToastCard t={t} {...props} />, {
    id: `urgent-${id}`,
    duration: Infinity,
  });
