import { useState } from "react";
import { Loader2, Phone } from "lucide-react";
import { useLogRiderCallMutation, type RiderCallOutcome } from "@/redux/api/bookingApi";
import { useCanAction } from "@/features/userAccess/useAccessScope";
import { actionToast } from "@/shared/feedback/actionToast";
import { apiErrorMessage } from "../utils/helpers";

const OUTCOMES: { key: RiderCallOutcome; label: string }[] = [
  { key: "reached", label: "Reached" },
  { key: "voicemail", label: "Left voicemail" },
  { key: "no_answer", label: "No answer" },
  { key: "retry", label: "Call again later" },
];

/** Dialable form of a saved phone number, "" when there is none. */
export const telHref = (phone: unknown): string => {
  const digits = String(phone ?? "").replace(/[^\d+]/g, "");
  return digits.replace(/\D/g, "").length >= 7 ? `tel:${digits}` : "";
};

/**
 * Call the rider and record how it went. The result is one line in the trip's
 * activity; the trip itself does not change.
 */
export const RiderCallLog = ({ bookingId, phone }: { bookingId: string; phone?: string }) => {
  const canAction = useCanAction();
  const [logCall, { isLoading }] = useLogRiderCallMutation();
  const [note, setNote] = useState("");
  const [saved, setSaved] = useState("");
  const href = telHref(phone);

  if (!canAction("/bookings", "edit")) {
    return href ? (
      <a href={href} className="text-xs font-semibold text-primary hover:underline">
        Call rider
      </a>
    ) : null;
  }

  const save = async (outcome: RiderCallOutcome, label: string) => {
    try {
      await logCall({ id: bookingId, outcome, note: note.trim() || undefined }).unwrap();
      setNote("");
      setSaved(label);
      actionToast({ key: `call:${bookingId}`, ok: true, title: "Call result saved" });
    } catch (err) {
      actionToast({
        key: `call:${bookingId}`,
        ok: false,
        title: apiErrorMessage(err, "Could not save the call result"),
      });
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-line-2 bg-bg/50 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-ink">Call the rider</p>
        {href ? (
          <a
            href={href}
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-primary hover:bg-bg"
          >
            <Phone size={12} /> {phone}
          </a>
        ) : (
          <span className="text-xs text-ink-4">No phone number on file</span>
        )}
      </div>
      <input
        value={note}
        maxLength={500}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Note about the call (optional)"
        aria-label="Note about the call"
        className="w-full rounded-lg border border-line bg-white px-3 py-2 text-xs text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
      />
      <div className="flex flex-wrap items-center gap-1.5">
        {OUTCOMES.map((o) => (
          <button
            key={o.key}
            type="button"
            disabled={isLoading}
            onClick={() => void save(o.key, o.label)}
            className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-2 hover:border-primary hover:text-primary disabled:opacity-50"
          >
            {o.label}
          </button>
        ))}
        {isLoading && <Loader2 size={13} className="animate-spin text-primary" />}
      </div>
      {saved && (
        <p role="status" className="text-xs text-ink-3">
          Saved: {saved}. It is listed in the trip activity.
        </p>
      )}
    </div>
  );
};
