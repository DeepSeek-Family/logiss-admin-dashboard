import { useEffect } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/shared/components/ui";
import { usePreviewBulkAssignMutation, type IBulkAssignBody } from "@/redux/api/bookingApi";
import { apiErrorMessage } from "../utils/helpers";

/**
 * Auto-Assign asks first (QA 23 Dec 2026, D36-44): each trip with its suggested
 * driver and the reason, and the trips nobody can take. Nothing is saved until
 * it is confirmed.
 */
export const AutoAssignPreview = ({
  request,
  isSaving,
  onConfirm,
  onClose,
}: {
  request: IBulkAssignBody;
  isSaving: boolean;
  onConfirm: (shown: NonNullable<IBulkAssignBody["shown"]>) => void;
  onClose: () => void;
}) => {
  const [load, { data, error, isUninitialized, isLoading }] = usePreviewBulkAssignMutation();
  useEffect(() => {
    void load(request);
    // Once per opening: the list must not change under the reader.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const plan = data?.data;
  const loading = isUninitialized || isLoading;
  const count = plan?.assignments.length ?? 0;

  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/45" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="auto-assign-title"
        className="relative z-10 flex max-h-[85vh] w-full max-w-2xl flex-col rounded-xl border border-line bg-white shadow-lg"
      >
        <div className="border-b border-line-2 px-6 py-4">
          <h3 id="auto-assign-title" className="text-base font-semibold text-ink">
            Suggested drivers
          </h3>
          <p className="mt-1 text-xs text-ink-4">
            Trips of today and tomorrow. On-duty drivers with a suitable vehicle who can reach the pickup in time, fewest empty
            miles first. Distances are estimates.
          </p>
        </div>

        <div className="min-h-32 flex-1 overflow-y-auto px-6 py-4">
          {loading ? (
            <p className="flex items-center justify-center gap-2 py-8 text-xs text-ink-4">
              <Loader2 size={16} className="animate-spin text-primary" /> Finding drivers…
            </p>
          ) : error || !plan ? (
            <p className="py-8 text-center text-xs text-urgent">
              {apiErrorMessage(error, "Could not load the suggested drivers")}
            </p>
          ) : (
            <>
              {count === 0 && (
                <p className="py-4 text-center text-xs text-ink-4">
                  {plan.skipped.length
                    ? "None of these trips can be auto-assigned."
                    : "No unassigned trips for today or tomorrow."}
                </p>
              )}
              <ul className="divide-y divide-line-2">
                {plan.assignments.map((a) => (
                  <li key={a.bookingId} className="py-2.5 text-xs">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                      <span className="font-semibold text-ink">
                        #{a.tripNumber} → {a.driverName || "Driver"}
                      </span>
                      <span className="text-ink-4 tabular-nums">
                        {a.serviceDate}, {a.pickupTime}
                      </span>
                    </div>
                    <p className="mt-0.5 text-ink-3">{a.reason}</p>
                  </li>
                ))}
              </ul>
              {plan.skipped.length > 0 && (
                <section className="mt-4">
                  <h4 className="text-xs font-semibold text-ink">
                    Not assigned ({plan.skipped.length})
                  </h4>
                  <ul className="mt-1 space-y-1 text-xs text-ink-3">
                    {plan.skipped.map((s) => (
                      <li key={s.bookingId}>
                        #{s.tripNumber}: {s.reason}
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-line-2 px-6 py-4">
          <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={isSaving || count === 0}
            onClick={() =>
              plan &&
              onConfirm(
                plan.assignments.map(({ bookingId, driverId }) => ({ bookingId, driverId })),
              )
            }
          >
            {isSaving ? "Assigning…" : `Assign ${count} ${count === 1 ? "trip" : "trips"}`}
          </Button>
        </div>
      </div>
    </div>
  );
};
