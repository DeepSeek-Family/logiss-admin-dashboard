/**
 * Pure rules for the Scheduled page (QA 12/22 round 5 #5, #6, #7, #18).
 */

type ScheduleTrip = {
  id: string;
  status?: string;
  rawStatus?: string;
  isApproved?: string;
  driverId?: unknown;
  vehicle?: { plate?: string } | null;
  scheduledTime?: string;
  pickup?: string;
  dropoff?: string;
  pickupAddressText?: string;
  dropoffAddressText?: string;
};

/** Trips that are over: nobody has to assign or drive them. */
const CLOSED_STATUSES = new Set([
  "cancelled",
  "declined",
  "rejected",
  "no-show",
  "no_show",
  "completed",
  "trip-completed",
]);

const lower = (v: unknown) => String(v ?? "").toLowerCase();

/** Cancelled, declined, no-show or completed. */
export const isClosedTrip = (trip: ScheduleTrip): boolean =>
  CLOSED_STATUSES.has(lower(trip.status)) ||
  CLOSED_STATUSES.has(lower(trip.rawStatus)) ||
  lower(trip.isApproved) === "rejected";

export const hasDriver = (trip: ScheduleTrip): boolean =>
  Boolean(trip.driverId) && String(trip.driverId) !== "null";

/** Still needs a driver: open trip with no driver, or waiting for review. */
export const isUnassignedWork = (trip: ScheduleTrip): boolean =>
  !isClosedTrip(trip) &&
  (!hasDriver(trip) || trip.status === "unassigned" || trip.status === "pending_review");

/** Bulk assign: approved, not started, and not a Will Call return still waiting. */
export const canAssignInSchedule = (trip: ScheduleTrip & { awaitingWillCall?: boolean }): boolean =>
  !isClosedTrip(trip) &&
  !trip.awaitingWillCall &&
  trip.isApproved !== "pending" &&
  ["confirmed", "assigned"].includes(lower(trip.rawStatus)) &&
  lower(trip.status) !== "arrived";

/**
 * Trip ids that clash: the same driver (or the same vehicle) on two open trips
 * whose times overlap. Unassigned and closed trips never conflict.
 */
export const findScheduleConflicts = <T extends ScheduleTrip>(
  trips: T[],
  durationMinutes: (trip: T) => number,
): Set<string> => {
  const conflicts = new Set<string>();
  const groups = new Map<string, T[]>();
  const add = (key: string, trip: T) => {
    const list = groups.get(key) || [];
    list.push(trip);
    groups.set(key, list);
  };

  for (const trip of trips || []) {
    if (isClosedTrip(trip) || !hasDriver(trip)) continue;
    const start = new Date(trip.scheduledTime || "").getTime();
    if (Number.isNaN(start)) continue;
    add(`driver:${String(trip.driverId)}`, trip);
    const plate = String(trip.vehicle?.plate || "").trim().toLowerCase();
    if (plate) add(`vehicle:${plate}`, trip);
  }

  for (const list of groups.values()) {
    const timed = list
      .map((trip) => {
        const start = new Date(trip.scheduledTime as string).getTime();
        return { trip, start, end: start + durationMinutes(trip) * 60000 };
      })
      .sort((a, b) => a.start - b.start);
    let latest = timed[0];
    for (let i = 1; i < timed.length; i++) {
      const cur = timed[i];
      if (latest && cur.start < latest.end && cur.trip.id !== latest.trip.id) {
        conflicts.add(cur.trip.id);
        conflicts.add(latest.trip.id);
      }
      if (!latest || cur.end > latest.end) latest = cur;
    }
  }
  return conflicts;
};

/** Pickup / drop-off as the booked street address; coordinates only if no text. */
export const routeStopText = (trip: ScheduleTrip, stop: "pickup" | "dropoff"): string => {
  const text = stop === "pickup" ? trip.pickupAddressText : trip.dropoffAddressText;
  const fallback = stop === "pickup" ? trip.pickup : trip.dropoff;
  return String(text || "").trim() || String(fallback || "").trim();
};

/** "1 booking", "2 bookings". */
export const countLabel = (count: number, singular: string, plural = `${singular}s`): string =>
  `${count} ${count === 1 ? singular : plural}`;

export interface ScheduleDayCounts {
  todayTotalTrips?: number;
  todayAssignedStatusTrips?: number;
  todayInProgressStatusTrips?: number;
  todayCompletedStatusTrips?: number;
}

/**
 * Number for the "Total Trips" card (QA 23 Dec 2026 P2b). The onboarding
 * counts are for the business "today" only, so they are used only when the
 * selected day is that day. Any other day counts the selected date: the
 * list's total from the server, else the trips loaded.
 */
export const scheduleTotalTrips = (
  isToday: boolean,
  onboarding: ScheduleDayCounts | undefined,
  listTotal: number | undefined,
  loadedTrips: number,
): number => {
  if (isToday && onboarding?.todayTotalTrips != null) return onboarding.todayTotalTrips;
  return typeof listTotal === "number" && listTotal >= loadedTrips ? listTotal : loadedTrips;
};

const STARTED = new Set([
  "dispatched",
  "en_route",
  "arrived",
  "in_trip",
  "in-progress",
  "trip-started",
]);

/**
 * Every trip in exactly one box, so the cards add up to the total
 * (QA 23 Dec 2026: 13 trips, 3 assigned, 0 unassigned).
 */
export const scheduleBuckets = (trips: ScheduleTrip[]) => {
  const counts = { assigned: 0, unassigned: 0, inProgress: 0, completed: 0, closed: 0 };
  for (const t of trips) {
    const states = [lower(t.status), lower(t.rawStatus)];
    if (isClosedTrip(t)) {
      if (states.some((s) => s === "completed" || s === "trip-completed")) counts.completed += 1;
      else counts.closed += 1;
    } else if (isUnassignedWork(t)) counts.unassigned += 1;
    else if (states.some((s) => STARTED.has(s))) counts.inProgress += 1;
    else counts.assigned += 1;
  }
  return counts;
};
