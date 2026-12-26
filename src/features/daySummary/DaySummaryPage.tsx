import { useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { Card, QueryFeedback, TripStatusBadge, UsDateInput } from "@/shared/components/ui";
import { useGetDaySummaryQuery, type IDaySummaryTrip } from "@/redux/api/bookingApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { businessNow } from "@/features/bookings/utils/businessTime";
import { formatTripId, formatUsDate } from "@/utils/helpers";
import { isYmd, parseNamedTrips, pickupMinutes } from "./daySummaryLink";

const nameOf = (p: { firstName?: string; lastName?: string } | null | undefined) =>
  [p?.firstName, p?.lastName].filter(Boolean).join(" ").trim();

/**
 * Where the "Daily summary" and "Unresolved trips" alerts lead: the trips of one
 * service day with a count per status. An "Unresolved trips" link names its
 * trips; the page then shows their status in the alert next to the one now.
 * Everything chosen here lives in the address, so Back returns to the same view.
 */
const DaySummaryPage = () => {
  const [params, setParams] = useSearchParams();
  const dateParam = params.get("date");
  const date = isYmd(dateParam) ? dateParam : businessNow().ymd;
  const status = params.get("status") ?? "";
  const tripsParam = params.get("trips");
  const named = useMemo(() => parseNamedTrips(tripsParam), [tripsParam]);

  const { currentData, isFetching, isError, error, refetch } = useGetDaySummaryQuery(
    { date, ids: [...named.keys()] },
    { refetchOnMountOrArgChange: true },
  );

  const setParam = (change: (next: URLSearchParams) => void) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        change(next);
        return next;
      },
      { replace: true },
    );

  const trips = useMemo(
    () =>
      (currentData?.trips ?? [])
        .filter((t) => !status || t.bookingStatus === status)
        .sort((a, b) => pickupMinutes(a.pickupTime) - pickupMinutes(b.pickupTime)),
    [currentData, status],
  );

  const changed = (t: IDaySummaryTrip) => {
    const then = named.get(t._id.toLowerCase());
    return Boolean(then) && then !== t.bookingStatus;
  };

  return (
    <div className="space-y-5 pb-12">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="type-page-title">
            {named.size ? "Trips in this alert" : "Day summary"}
          </h1>
          <p className="mt-1 text-sm text-ink-3">
            {named.size
              ? `Service date ${formatUsDate(date)}. The status now may differ from the one in the alert.`
              : "Trips of one service day, with their status now."}
          </p>
          {named.size > 0 && (
            <button
              type="button"
              onClick={() =>
                setParam((next) => {
                  next.delete("trips");
                  next.delete("status");
                })
              }
              className="mt-1 text-xs font-semibold text-primary hover:underline"
            >
              Show every trip of {formatUsDate(date)}
            </button>
          )}
        </div>
        <div className="w-44">
          <UsDateInput
            value={date}
            aria-label="Service date"
            onChange={(next) => {
              if (!isYmd(next) || next === date) return;
              setParam((p) => {
                p.set("date", next);
                p.delete("trips");
                p.delete("status");
              });
            }}
            className="h-10 w-full rounded-lg border border-line-2 bg-white px-3 pr-9 text-sm font-medium text-ink outline-none focus:border-primary"
          />
        </div>
      </div>

      {isError ? (
        <QueryFeedback
          title="Could not load this day"
          message={apiErrorMessage(error, "Try again.")}
          onRetry={() => refetch()}
        />
      ) : !currentData ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2" aria-label="Filter by status">
            <button
              type="button"
              aria-pressed={!status}
              onClick={() => setParam((p) => p.delete("status"))}
              className={`rounded-xl border px-3 py-2 text-sm font-semibold ${!status ? "border-primary bg-primary-tint text-primary" : "border-line-2 bg-white text-ink-3 hover:bg-bg"}`}
            >
              All {currentData.total}
            </button>
            {currentData.counts.map((c) => (
              <button
                key={c.status}
                type="button"
                aria-pressed={status === c.status}
                onClick={() =>
                  setParam((p) =>
                    status === c.status ? p.delete("status") : p.set("status", c.status),
                  )
                }
                className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-semibold text-ink ${status === c.status ? "border-primary bg-primary-tint" : "border-line-2 bg-white hover:bg-bg"}`}
              >
                <TripStatusBadge status={c.status} /> {c.count}
              </button>
            ))}
            {isFetching && <Loader2 size={16} className="animate-spin text-ink-4" />}
          </div>

          {currentData.hidden > 0 && (
            <p className="rounded-xl border border-line-2 bg-bg px-4 py-3 text-sm text-ink-3">
              {currentData.hidden} trip{currentData.hidden === 1 ? "" : "s"} from the alert can't be
              shown: removed since, or outside the Funding Sources you can see.
            </p>
          )}

          <Card className="overflow-hidden p-0">
            {trips.length === 0 ? (
              <p className="p-10 text-center text-sm text-ink-4">No trips to show.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-left">
                  <thead className="border-b border-line-2 bg-bg/60">
                    <tr>
                      <th className="px-4 py-3 type-th">Trip</th>
                      <th className="px-4 py-3 type-th">Pickup</th>
                      <th className="px-4 py-3 type-th">Rider</th>
                      <th className="px-4 py-3 type-th">Driver</th>
                      <th className="px-4 py-3 type-th">Funding Source</th>
                      {named.size > 0 && <th className="px-4 py-3 type-th">In the alert</th>}
                      <th className="px-4 py-3 type-th">Now</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line-2">
                    {trips.map((t) => (
                      <tr key={t._id} className="text-sm hover:bg-bg/40">
                        <td className="px-4 py-3 whitespace-nowrap">
                          <Link
                            to={`/bookings?bookingId=${t._id}`}
                            className="font-semibold text-primary hover:underline"
                          >
                            {formatTripId(t._id)}
                          </Link>
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-ink-2">
                          {t.pickupTime || "Will Call"}
                        </td>
                        <td className="px-4 py-3 text-ink">{nameOf(t.userId) || "—"}</td>
                        <td className="px-4 py-3 text-ink-2">{nameOf(t.driverId) || "No driver"}</td>
                        <td className="px-4 py-3 text-ink-2">{t.countyId?.name || "Private pay"}</td>
                        {named.size > 0 && (
                          <td className="px-4 py-3">
                            {named.get(t._id.toLowerCase()) ? (
                              <TripStatusBadge status={named.get(t._id.toLowerCase())!} />
                            ) : (
                              "—"
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 whitespace-nowrap">
                          <TripStatusBadge status={t.bookingStatus || "pending"} />
                          {changed(t) && (
                            <span className="ml-2 text-xs font-semibold text-ink-3">Changed</span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {!status && currentData.trips.length < currentData.total && (
            <p className="text-xs text-ink-4">
              Showing {currentData.trips.length} of {currentData.total} trips.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default DaySummaryPage;
