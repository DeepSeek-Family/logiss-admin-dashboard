import { addMinutes, estimateTripDurationMinutes } from "./dateTime";
import { isClosedTrip } from "./schedule";

/** Driving time and miles of one leg; null = not known (yet). */
export type RunSheetLeg = { minutes: number | null; miles: number | null };

export type RunSheetRoutes = {
  /** Depot to the first pickup / last drop-off to the depot. */
  pullOut?: RunSheetLeg;
  pullIn?: RunSheetLeg;
  /** With the rider, by trip id. */
  trips: Record<string, RunSheetLeg>;
  /** Empty drive to this trip's pickup from the drop-off before it, by trip id. */
  empty: Record<string, RunSheetLeg>;
};

export type RunSheetSegment<T> =
  | { kind: "pullout"; time: Date | null; leg?: RunSheetLeg; trip: T }
  | { kind: "pullin"; time: Date | null; leg?: RunSheetLeg; trip: T }
  | { kind: "trip"; trip: T; start: Date; end: Date }
  | { kind: "overlap"; mins: number }
  /** Less time between two trips than the drive takes. */
  | { kind: "tight"; gapMins: number; leg: RunSheetLeg }
  | { kind: "gap"; standbyMins: number; leg?: RunSheetLeg };

type RunSheetTrip = {
  id: string;
  scheduledTime?: string;
  status?: string;
  rawStatus?: string;
  isApproved?: string;
};

/** Boarding, securing and drop-off, on top of the drive (same as the estimate). */
export const BOARDING_MIN = 12;

const isDone = (t: RunSheetTrip) =>
  [t.status, t.rawStatus].some((s) => s === "completed" || s === "trip-completed");

/** Trips a driver really drives: not cancelled, declined or no-show. */
export const isDrivenTrip = (t: RunSheetTrip) => !isClosedTrip(t) || isDone(t);

export const runTripMinutes = (trip: RunSheetTrip, leg?: RunSheetLeg): number =>
  leg?.minutes != null
    ? Math.round(leg.minutes) + BOARDING_MIN
    : estimateTripDurationMinutes(trip as Record<string, unknown>);

/** Pull-out, trips with the empty drives between them, pull-in. */
export const buildRunSheet = <T extends RunSheetTrip>(
  sorted: T[],
  routes: RunSheetRoutes,
): RunSheetSegment<T>[] => {
  if (!sorted.length) return [];
  const startOf = (t: T) => new Date(t.scheduledTime ?? "");
  const endOf = (t: T) => addMinutes(startOf(t), runTripMinutes(t, routes.trips[t.id]));
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  const segments: RunSheetSegment<T>[] = [
    {
      kind: "pullout",
      trip: first,
      leg: routes.pullOut,
      time: routes.pullOut?.minutes != null ? addMinutes(startOf(first), -routes.pullOut.minutes) : null,
    },
  ];
  sorted.forEach((trip, i) => {
    if (i > 0) {
      const gap = (startOf(trip).getTime() - endOf(sorted[i - 1]).getTime()) / 60_000;
      const leg = routes.empty[trip.id];
      const drive = leg?.minutes ?? 0;
      if (gap < -1) segments.push({ kind: "overlap", mins: -gap });
      else if (leg && drive > gap + 1) segments.push({ kind: "tight", gapMins: Math.max(0, gap), leg });
      else segments.push({ kind: "gap", standbyMins: Math.max(0, gap - drive), leg });
    }
    segments.push({ kind: "trip", trip, start: startOf(trip), end: endOf(trip) });
  });
  const lastEnd = new Date(Math.max(...sorted.map((t) => endOf(t).getTime())));
  segments.push({
    kind: "pullin",
    trip: last,
    leg: routes.pullIn,
    time: routes.pullIn?.minutes != null ? addMinutes(lastEnd, routes.pullIn.minutes) : null,
  });
  return segments;
};

/** Miles without a rider; null when no leg is measured. */
export const emptyMiles = (routes: RunSheetRoutes): number | null => {
  const legs = [routes.pullOut, routes.pullIn, ...Object.values(routes.empty)].filter(
    (l): l is RunSheetLeg => l?.miles != null,
  );
  return legs.length ? legs.reduce((sum, l) => sum + (l.miles as number), 0) : null;
};

/**
 * Minutes the rider was on board, from the driver's own taps. A length, not a
 * clock time: the stamps are on the server's clock.
 */
export const actualRideMinutes = (t: {
  driverPicupAt?: string;
  driverDropOffAt?: string;
}): number | null => {
  const at = (v?: string) => new Date(String(v || "").replace(" ", "T")).getTime();
  const mins = (at(t.driverDropOffAt) - at(t.driverPicupAt)) / 60_000;
  return Number.isFinite(mins) && mins >= 0 ? Math.round(mins) : null;
};

/** On duty from pull-out to pull-in; without a depot, first pickup to the end of the last trip. */
export const dutyHours = (segments: RunSheetSegment<unknown>[]): { start: Date; end: Date } | null => {
  const trips = segments.flatMap((s) => (s.kind === "trip" ? [s] : []));
  if (!trips.length) return null;
  const first = segments[0];
  const last = segments[segments.length - 1];
  return {
    start: (first.kind === "pullout" && first.time) || trips[0].start,
    // Overlapping trips: the one that starts last may not end last.
    end:
      (last.kind === "pullin" && last.time) ||
      new Date(Math.max(...trips.map((t) => t.end.getTime()))),
  };
};
