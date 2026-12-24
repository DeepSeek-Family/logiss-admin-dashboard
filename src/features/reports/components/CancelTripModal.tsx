import { useState } from "react";
import { AlertTriangle, Clock, X } from "lucide-react";
import { Card, Button } from "@/shared/components/ui";
import {
  useCancelBookingSeriesMutation,
  useGetBookingSeriesQuery,
  useGetCancelPreviewQuery,
} from "@/redux/api/bookingApi";
import { SeriesTripList } from "@/features/bookings/components/SeriesTripList";
import {
  cancelScopeOptions,
  totalCancelFee,
  tripsInScope,
  type CancelScope,
} from "@/features/bookings/utils/series";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import { formatTripId, money } from "@/utils/helpers";
import { apiErrorMessage, CANCEL_NOTE_MAX, cancelDialogTitle } from "@/features/bookings/utils/helpers";
import { stillOpenLines } from "@/features/bookings/utils/tripActions";

interface CancelTripModalProps {
  onClose: () => void;
  /** `note`: optional staff note (max 500), sent as `note` with the cancel / no-show. */
  onConfirm: (reason: string, note?: string) => void;
  /** Bulk cancel: how many trips are selected. */
  count?: number;
  freeCancelHours?: number;
  lateCancelCharge?: number;
  noShowCharge?: number;
  /** Single cancel: the trip, so the dialog can show its actual fee. */
  bookingId?: string;
  /** Single cancel: the trip number shown in the title ("#LOGISS-30D8E3"). */
  tripLabel?: string;
  /** Both legs / a series were cancelled here (this dialog also closes). */
  onSeriesCancelled?: () => void;
}

export const CancelTripModal = ({
  onClose,
  onConfirm,
  count = 1,
  freeCancelHours = 2,
  lateCancelCharge = 0,
  noShowCharge = 0,
  bookingId,
  tripLabel,
  onSeriesCancelled,
}: CancelTripModalProps) => {
  const [reason, setReason] = useState("Rider Request");
  const [note, setNote] = useState("");
  // QA 2026-12-19: the server's own calculation (same as the cancel uses).
  const { data: preview, isFetching: previewLoading } = useGetCancelPreviewQuery(bookingId ?? "", {
    skip: !bookingId || count > 1,
  });
  const fee = preview ? (reason === "No Show" ? preview.noShow : preview.cancel) : null;
  // QA 2026-12-22 (F): no-show rules shown apart from cancel rules (server text).
  const ruleList = (v: unknown): string[] =>
    Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
  const cancelRules = ruleList(preview?.rules?.cancel);
  const noShowRules = ruleList(preview?.rules?.noShow);
  const ruleSections = [
    {
      key: "cancel",
      title: "Cancellation rules",
      rules: cancelRules,
      active: reason !== "No Show",
    },
    { key: "noShow", title: "No-show rules", rules: noShowRules, active: reason === "No Show" },
  ].filter((r) => r.rules.length > 0);
  // QA 23 Dec 2026: cancel this trip, both legs, later dates or the series.
  // A no-show is always one trip.
  const { data: seriesTrips } = useGetBookingSeriesQuery(bookingId ?? "", {
    skip: !bookingId || count > 1,
  });
  const [cancelSeries, { isLoading: cancellingSeries }] = useCancelBookingSeriesMutation();
  const [pickedScope, setPickedScope] = useState<CancelScope>("one");
  const scopeOptions = reason === "No Show" ? [] : cancelScopeOptions(seriesTrips);
  const scope = scopeOptions.some((o) => o.scope === pickedScope) ? pickedScope : "one";
  const scopeTrips = scope === "one" ? [] : tripsInScope(seriesTrips, scope);
  const scopeFee = totalCancelFee(scopeTrips);
  // The other leg / the rest of the series is not cancelled.
  const stillOpen = scope === "one" ? stillOpenLines(preview?.related) : [];
  const reasons = [
    {
      id: "Rider Request",
      label: "Rider Requested Cancellation",
      sub: "Rider called to cancel due to personal reasons or schedule change.",
    },
    {
      id: "No Driver",
      label: "No Driver Available",
      sub: "Could not find a compatible driver for this time/route.",
    },
    {
      id: "Vehicle Issue",
      label: "Vehicle / Technical Issue",
      sub: "Assigned vehicle breakdown or system-related error.",
    },
    {
      id: "No Show",
      label: "Rider No-Show",
      sub: "Driver reached pickup point but rider was not present.",
    },
    {
      id: "Admin Error",
      label: "Administrative / Duplicate",
      sub: "Incorrect data entry or duplicate booking found.",
    },
  ];

  const confirm = async () => {
    // The full reason text (as shown), not the short option id.
    const reasonText = reasons.find((r) => r.id === reason)?.label ?? reason;
    const noteText = note.trim() || undefined;
    if (scope === "one" || !bookingId) {
      onConfirm(reasonText, noteText);
      return;
    }
    const key = `cancel:${bookingId}`;
    try {
      const res = await cancelSeries({
        id: bookingId,
        scope,
        bookingIds: scopeTrips.map((t) => t.id),
        cancellationReason: reasonText,
        ...(noteText ? { note: noteText } : {}),
      }).unwrap();
      actionToast({ key, ok: true, title: res.message, warnings: responseWarnings(res) });
      onSeriesCancelled?.();
      onClose();
    } catch (err) {
      actionToast({ key, ok: false, title: apiErrorMessage(err, "Failed to cancel these trips") });
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-ink/60 backdrop-blur-md   duration-300"
        onClick={onClose}
      />
      <Card className="relative w-full max-w-2xl max-h-[95vh] overflow-y-auto   duration-200 shadow-lg border-line-2">
        <div className="flex items-center justify-between p-6 border-b border-line-2 bg-white">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-urgent-light rounded-xl flex items-center justify-center border border-urgent/10">
              <AlertTriangle size={20} className="text-urgent" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink leading-none">
                {cancelDialogTitle(count, tripLabel ?? (bookingId ? formatTripId(bookingId) : undefined))}
              </h2>
              <p className="text-xs text-ink-3 mt-1 font-medium">
                Please select the official reason for this cancellation.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-bg rounded-lg text-ink-4 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5 bg-white grid grid-cols-1 md:grid-cols-2 gap-4">
          {reasons.map((r) => (
            <label
              key={r.id}
              className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-colors cursor-pointer ${reason === r.id ? "border-urgent bg-urgent-light/20 shadow-sm" : "border-line-2 hover:border-line"}`}
            >
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0 ${reason === r.id ? "border-urgent" : "border-line-2"}`}
              >
                {reason === r.id && <div className="w-2.5 h-2.5 rounded-full bg-urgent" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">{r.label}</p>
                <p className="text-xs font-medium text-ink-3 leading-tight mt-0.5">{r.sub}</p>
              </div>
              <input
                type="radio"
                className="hidden"
                name="reason"
                checked={reason === r.id}
                onChange={() => setReason(r.id)}
              />
            </label>
          ))}
        </div>
        {ruleSections.length > 0 && (
          <div
            className={`px-5 pb-4 bg-white grid grid-cols-1 gap-3 ${ruleSections.length > 1 ? "md:grid-cols-2" : ""}`}
          >
            {ruleSections.map((sec) => (
              <div
                key={sec.key}
                className={`rounded-xl border p-3 ${sec.active ? "border-urgent/30 bg-urgent-light/10" : "border-line-2 bg-bg/40"}`}
              >
                <p className="text-xs font-semibold text-ink mb-1">{sec.title}</p>
                <ul className="list-disc pl-4 space-y-0.5">
                  {sec.rules.map((r) => (
                    <li key={r} className="text-xs text-ink-3 leading-snug">
                      {r}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}
        {scopeOptions.length > 0 && (
          <fieldset className="space-y-2 bg-white px-5 pb-4">
            <legend className="mb-2 text-xs font-semibold text-ink">What to cancel</legend>
            <div className="flex flex-wrap gap-2">
              {scopeOptions.map((o) => (
                <label
                  key={o.scope}
                  className={`flex cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium text-ink ${scope === o.scope ? "border-urgent bg-urgent-light/20" : "border-line-2 hover:border-line"}`}
                >
                  <input
                    type="radio"
                    name="cancel-scope"
                    checked={scope === o.scope}
                    onChange={() => setPickedScope(o.scope)}
                  />
                  {o.label}
                </label>
              ))}
            </div>
            {scopeTrips.length > 0 && <SeriesTripList trips={scopeTrips} showFee />}
          </fieldset>
        )}
        {stillOpen.length > 0 && (
          <div className="px-5 pb-4 bg-white">
            <div className="rounded-xl border border-warning/30 bg-warning/10 p-3" role="note">
              <p className="text-xs font-semibold text-ink mb-1">Only this trip is changed</p>
              {stillOpen.map((line) => (
                <p key={line} className="text-xs text-ink-3 leading-snug">
                  {line}
                </p>
              ))}
            </div>
          </div>
        )}
        <div className="px-5 pb-5 bg-white">
          <label htmlFor="cancel-note" className="text-xs font-medium text-ink-3">
            Note <span className="text-ink-4">(optional)</span>
          </label>
          <textarea
            id="cancel-note"
            rows={2}
            maxLength={CANCEL_NOTE_MAX}
            value={note}
            onChange={(e) => setNote(e.target.value.slice(0, CANCEL_NOTE_MAX))}
            placeholder="Anything staff should know about this cancellation"
            className="mt-1 w-full rounded-xl border border-line-2 px-3 py-2 text-xs text-ink outline-none focus:ring-2 focus:ring-urgent/10 resize-none"
          />
          <p className="text-right text-xs text-ink-4">
            {note.length}/{CANCEL_NOTE_MAX}
          </p>
        </div>
        <div className="p-6 bg-bg/50 border-t border-line-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <Clock size={16} />
            <span className="text-xs font-medium">
              {scope !== "one"
                ? `Total fee for ${scopeTrips.length} trips: ${money(scopeFee.total)} (passenger ${money(scopeFee.passenger)} / payer ${money(scopeFee.payer)})`
                : previewLoading
                ? "Checking the fee…"
                : fee
                  ? fee.totalPrice > 0
                    ? `${reason === "No Show" ? "No-show" : "Cancellation"} fee: ${money(fee.totalPrice)} (passenger ${money(fee.passengerCoPay)} / payer ${money(fee.organizationContribution)})`
                    : reason === "No Show"
                      ? "No no-show fee for this trip"
                      : `No fee: ${fee.hoursBeforePickup ?? "?"}h before pickup (free ${fee.freeWindowHours ?? freeCancelHours}h+ ahead)`
                  : `Free if cancelled ${freeCancelHours}h+ before pickup`}
            </span>
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" onClick={onClose}>
              Keep Booking
            </Button>
            <Button variant="danger" disabled={cancellingSeries} onClick={() => void confirm()}>
              {scope !== "one"
                ? cancellingSeries
                  ? "Cancelling…"
                  : `Cancel ${scopeTrips.length} Trips`
                : reason === "No Show"
                ? count > 1
                  ? `Mark ${count} as No-Show`
                  : "Mark as No-Show"
                : count > 1
                  ? `Cancel ${count} Bookings`
                  : "Confirm Cancellation"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
