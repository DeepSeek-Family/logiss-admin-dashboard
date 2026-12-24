import type { BookingSeriesScope, IBookingSeriesTrip } from "@/redux/api/bookingApi";

/** "one" = only the trip that was clicked. */
export type CancelScope = "one" | BookingSeriesScope;

export const tripsInScope = (
  trips: IBookingSeriesTrip[] | undefined,
  scope: BookingSeriesScope,
): IBookingSeriesTrip[] => (trips ?? []).filter((t) => t.scopes.includes(scope));

const plural = (n: number, word: string) => `${n} ${n === 1 ? word : `${word}s`}`;

/** "6 days, 12 trips": a round trip is two trips on one day. */
export const daysAndTrips = (trips: IBookingSeriesTrip[]): string =>
  `${plural(new Set(trips.map((t) => t.serviceDate)).size, "day")}, ${plural(trips.length, "trip")}`;

/**
 * Choices in the cancel dialog. A scope is offered only when it cancels more
 * than the trip itself, and "whole series" only when it adds earlier dates.
 */
export const cancelScopeOptions = (
  trips: IBookingSeriesTrip[] | undefined,
): { scope: CancelScope; label: string; count: number }[] => {
  const both = tripsInScope(trips, "both");
  const future = tripsInScope(trips, "future");
  const series = tripsInScope(trips, "series");
  const options: { scope: CancelScope; label: string; count: number }[] = [];
  if (both.length > 1) options.push({ scope: "both", label: "Both legs of this date", count: both.length });
  if (future.length > Math.max(1, both.length)) {
    options.push({
      scope: "future",
      label: `This and later dates (${daysAndTrips(future)})`,
      count: future.length,
    });
  }
  if (series.length > Math.max(1, future.length)) {
    options.push({
      scope: "series",
      label: `Every date not started yet (${daysAndTrips(series)})`,
      count: series.length,
    });
  }
  return options.length ? [{ scope: "one", label: "Only this trip", count: 1 }, ...options] : [];
};

export const totalCancelFee = (trips: IBookingSeriesTrip[]) =>
  trips.reduce(
    (sum, t) => ({
      passenger: sum.passenger + (t.cancelFee.passengerCoPay || 0),
      payer: sum.payer + (t.cancelFee.organizationContribution || 0),
      total: sum.total + (t.cancelFee.totalPrice || 0),
    }),
    { passenger: 0, payer: 0, total: 0 },
  );
