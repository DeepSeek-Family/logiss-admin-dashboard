import { useState } from "react";
import { createPortal } from "react-dom";
import { CalendarPlus, Clock, Loader2, Repeat, X } from "lucide-react";
import { Button, Card, UsDateInput } from "@/shared/components/ui";
import {
  useExtendBookingSeriesMutation,
  useGetBookingSeriesQuery,
  useUpdateBookingSeriesTimesMutation,
} from "@/redux/api/bookingApi";
import { actionToast } from "@/shared/feedback/actionToast";
import { formatUsDate } from "@/utils/helpers";
import { apiErrorMessage, toApiTime } from "../utils/helpers";
import { daysAndTrips, tripsInScope } from "../utils/series";
import { SeriesTripList } from "./SeriesTripList";

const INPUT =
  "h-10 w-full rounded-xl border border-line-2 bg-white px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10";

interface RecurringSeriesModalProps {
  bookingId: string;
  legRole?: string | null;
  onClose: () => void;
}

/** Change the times of several dates at once, or add dates to a recurring booking. */
export const RecurringSeriesModal = ({ bookingId, legRole, onClose }: RecurringSeriesModalProps) => {
  const { data, isFetching, isError } = useGetBookingSeriesQuery(bookingId, {
    refetchOnMountOrArgChange: true,
  });
  const [updateTimes, { isLoading: savingTimes }] = useUpdateBookingSeriesTimesMutation();
  const [extend, { isLoading: extending }] = useExtendBookingSeriesMutation();
  const [scope, setScope] = useState<"future" | "series">("future");
  const [pickup, setPickup] = useState("");
  const [appointment, setAppointment] = useState("");
  const [endDate, setEndDate] = useState("");
  const [skipDate, setSkipDate] = useState("");
  const [skipped, setSkipped] = useState<string[]>([]);

  const series = tripsInScope(data, "series");
  const isReturn = legRole === "return";
  // Outbound times never go onto return trips, and the other way round.
  const affected = tripsInScope(data, scope).filter((t) => (t.legRole ?? null) === (legRole ?? null));
  const lastDate = series[series.length - 1]?.serviceDate;
  const busy = savingTimes || extending;

  const run = async (
    key: string,
    work: () => Promise<{ message: string; warnings?: string[] }>,
    failed: string,
  ) => {
    try {
      const res = await work();
      actionToast({ key, ok: true, title: res.message, warnings: res.warnings });
      onClose();
    } catch (err) {
      actionToast({ key, ok: false, title: apiErrorMessage(err, failed) });
    }
  };

  const saveTimes = () =>
    run(
      `series-times:${bookingId}`,
      () =>
        updateTimes({
          id: bookingId,
          scope,
          bookingIds: affected.map((t) => t.id),
          ...(pickup ? { pickupTime: toApiTime(pickup) } : {}),
          ...(appointment && !isReturn ? { appointmentTime: toApiTime(appointment) } : {}),
        }).unwrap(),
      "Failed to change the times",
    );

  const addDates = () =>
    run(
      `series-extend:${bookingId}`,
      () =>
        extend({
          id: bookingId,
          endDate,
          ...(skipped.length ? { excludeDates: skipped } : {}),
        }).unwrap(),
      "Failed to extend the recurring booking",
    );

  return createPortal(
    <div className="fixed inset-0 z-[210] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-ink/60" onClick={busy ? undefined : onClose} />
      <Card className="relative max-h-[92vh] w-full max-w-xl overflow-y-auto border-line-2 p-0 shadow-lg">
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="series-title"
          className="flex items-center justify-between border-b border-line-2 px-5 py-4"
        >
          <div>
            <h2 id="series-title" className="flex items-center gap-2 text-lg font-semibold text-ink">
              <Repeat size={18} className="text-primary" /> Recurring booking
            </h2>
            <p className="mt-1 text-xs text-ink-4">
              {isFetching && !data
                ? "Loading trips…"
                : `Not started yet: ${daysAndTrips(series)}${lastDate ? `, last on ${formatUsDate(lastDate)}` : ""}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={busy}
            aria-label="Close"
            className="rounded-lg p-2 text-ink-4 hover:bg-bg"
          >
            <X size={18} />
          </button>
        </div>

        {isError ? (
          <p className="px-5 py-8 text-sm text-urgent">Could not load the trips of this booking.</p>
        ) : (
          <div className="space-y-6 p-5">
            <section className="space-y-3">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <Clock size={15} className="text-primary" /> Change times
              </h3>
              <select
                aria-label="Which dates to change"
                className={INPUT}
                value={scope}
                onChange={(e) => setScope(e.target.value as "future" | "series")}
              >
                <option value="future">This and later dates</option>
                <option value="series">Every date not started yet</option>
              </select>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-xs text-ink-3">
                  New pickup time
                  <input
                    type="time"
                    className={`${INPUT} mt-1`}
                    value={pickup}
                    onChange={(e) => setPickup(e.target.value)}
                  />
                </label>
                {!isReturn && (
                  <label className="text-xs text-ink-3">
                    New appointment time
                    <input
                      type="time"
                      className={`${INPUT} mt-1`}
                      value={appointment}
                      onChange={(e) => setAppointment(e.target.value)}
                    />
                  </label>
                )}
              </div>
              <SeriesTripList trips={affected} />
              <Button
                className="w-full"
                disabled={busy || !affected.length || (!pickup && !appointment)}
                onClick={() => void saveTimes()}
              >
                {savingTimes
                  ? "Saving…"
                  : `Change ${affected.length} ${legRole ?? ""} ${affected.length === 1 ? "trip" : "trips"}`.replace("  ", " ")}
              </Button>
            </section>

            <section className="space-y-3 border-t border-line-2 pt-5">
              <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <CalendarPlus size={15} className="text-primary" /> Add dates
              </h3>
              <p className="text-xs text-ink-4">
                Same weekdays, times and addresses. New trips start in Pending Review at the current
                rates.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div className="text-xs text-ink-3">
                  <label htmlFor="series-end">New end date</label>
                  <UsDateInput
                    id="series-end"
                    className={`${INPUT} mt-1`}
                    min={lastDate}
                    value={endDate}
                    onChange={setEndDate}
                  />
                </div>
                <div className="text-xs text-ink-3">
                  <label htmlFor="series-skip">Skip a day (holiday)</label>
                  <UsDateInput
                    id="series-skip"
                    className={`${INPUT} mt-1`}
                    min={lastDate}
                    max={endDate || undefined}
                    value={skipDate}
                    onChange={(day) => {
                      if (/^\d{4}-\d{2}-\d{2}$/.test(day)) {
                        setSkipped((prev) => (prev.includes(day) ? prev : [...prev, day].sort()));
                        setSkipDate("");
                      } else setSkipDate(day);
                    }}
                  />
                </div>
              </div>
              {skipped.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {skipped.map((day) => (
                    <button
                      key={day}
                      type="button"
                      onClick={() => setSkipped((prev) => prev.filter((d) => d !== day))}
                      className="inline-flex items-center gap-1 rounded-md border border-line-2 bg-bg px-2 py-0.5 text-xs text-ink"
                    >
                      {formatUsDate(day)} <X size={11} aria-label="Remove" />
                    </button>
                  ))}
                </div>
              )}
              <Button
                variant="outline"
                className="w-full"
                disabled={busy || !endDate}
                onClick={() => void addDates()}
              >
                {extending ? <Loader2 size={15} className="animate-spin" /> : "Extend recurring booking"}
              </Button>
            </section>
          </div>
        )}
      </Card>
    </div>,
    document.body,
  );
};
