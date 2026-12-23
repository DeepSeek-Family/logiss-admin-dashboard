import type { ILiveDriver } from "@/redux/api/driverTrackingApi";
import type { TripActivity } from "@/redux/api/tripActivityApi";
import { tripActivityMeta } from "@/features/adminDashboard/utils/tripActivityHelpers";
import { formatTime } from "@/utils/helpers";
import { businessNow, type BusinessNow } from "@/features/bookings/utils/businessTime";

/**
 * Server statuses of a trip on Live Trips (same as GET /booking/live):
 * assigned, in-progress (en route), confirmed (arrived), trip-started
 * (picked up). The page used dashboard words ("en_route", "in_trip", …) that
 * no trip ever has, so only "assigned" could match.
 */
export const LIVE_TRIP_STATUSES = ["assigned", "in-progress", "confirmed", "trip-started"] as const;

/** Shown when a value is missing (never a made-up time or name). */
export const NO_VALUE = "-";

/** True while the trip has a driver and is not finished (dropped off, completed, cancelled, no-show). */
export const isLiveTrip = (
  trip: { rawStatus?: string; status?: string; driverId?: string | null } | null | undefined,
): boolean => {
  if (!trip?.driverId) return false;
  const s = String(trip.rawStatus ?? trip.status ?? "").toLowerCase();
  return (LIVE_TRIP_STATUSES as readonly string[]).includes(s);
};

export type DriverLocationState =
  | { kind: "live"; label: string }
  | { kind: "last_known"; label: string }
  | { kind: "none"; label: "No location" };

/** Where the trip's driver is, from GET /driver-tracking/live. No position = "No location". */
export const driverLocationState = (
  driverId: string | null | undefined,
  liveDrivers: ILiveDriver[] | undefined,
): DriverLocationState => {
  const fix = driverId
    ? (liveDrivers ?? []).find((d) => String(d.driverId) === String(driverId))?.location
    : null;
  if (!fix) return { kind: "none", label: "No location" };
  return fix.live
    ? { kind: "live", label: "Live location" }
    : { kind: "last_known", label: `Last known ${formatTime(fix.at) || ""}`.trim() };
};

export type LiveActivityRow = { id: string; event: string; time: string };

/** The trip's real driver steps, oldest first (empty = "No activity yet"). */
export const liveActivityRows = (activities: TripActivity[] | undefined): LiveActivityRow[] =>
  [...(activities ?? [])]
    .filter((a) => a && a.occurredAt)
    .sort((a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt))
    .map((a) => ({
      id: a._id,
      event: tripActivityMeta(a.type).label,
      time: formatTime(a.occurredAt) || NO_VALUE,
    }));

/** A text value or "-". */
export const orDash = (value: unknown): string => {
  const s = value == null ? "" : String(value).trim();
  return s ? s : NO_VALUE;
};

export type LiveTripDay = {
  /** "12/09/2026" (service day, never shifted by the browser zone); "" when unknown. */
  dateLabel: string;
  /** Service day is not today (Eastern): show the date next to the time. */
  showDate: boolean;
  /** Service day is before today in the business time zone (Eastern). */
  overdue: boolean;
};

/**
 * QA round 6 #4: a trip from an earlier day still open on Live Trips shows
 * its date and an "Overdue" mark. Client 23 Dec: such trips stay on Live
 * Trips (in the "Overdue" section) until dispatch closes them; closed trips
 * never come back from GET /booking/live.
 */
export const liveTripDay = (
  serviceDate: string | null | undefined,
  now: BusinessNow = businessNow(),
): LiveTripDay => {
  const ymd = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(serviceDate ?? "").trim());
  if (!ymd) return { dateLabel: "", showDate: false, overdue: false };
  const day = `${ymd[1]}-${ymd[2]}-${ymd[3]}`;
  return {
    dateLabel: `${ymd[2]}/${ymd[3]}/${ymd[1]}`,
    showDate: day !== now.ymd,
    overdue: day < now.ymd,
  };
};

export type LiveTripSections<T> = {
  /** Open trips whose service day is before today (Eastern), oldest first as the server sends them. */
  overdue: T[];
  /** Every other open trip: today's, plus an on-the-road trip dated later. */
  current: T[];
};

/** Open statuses an earlier day's trip is overdue in, with or without a driver. */
const OVERDUE_WITHOUT_DRIVER = ["assigned", "confirmed", "in-progress"];

/**
 * QA 23 Dec retest: an approved trip from an earlier day that still has no
 * driver (assigned / confirmed / in-progress) is overdue too; it showed up
 * only once a driver was assigned. Pending Review and declined trips are not
 * (same rule as GET /booking/live).
 */
export const isOverdueWithoutDriver = (
  trip:
    | {
        rawStatus?: string;
        status?: string;
        driverId?: string | null;
        serviceDate?: string | null;
        isApproved?: string | null;
      }
    | null
    | undefined,
  now: BusinessNow = businessNow(),
): boolean => {
  if (!trip || trip.driverId) return false;
  if (trip.isApproved === "pending" || trip.isApproved === "rejected") return false;
  if (trip.status === "pending_review") return false;
  const s = String(trip.rawStatus ?? trip.status ?? "").toLowerCase();
  return OVERDUE_WITHOUT_DRIVER.includes(s) && liveTripDay(trip.serviceDate, now).overdue;
};

/**
 * Client 23 Dec 2026: Live Trips lists unresolved trips from earlier days in
 * a separate "Overdue" section. Closed trips are dropped here too (same rule
 * as isLiveTrip), so a trip dispatch completes, cancels or marks no-show
 * leaves the page on the next refresh. A driverless trip is kept only when
 * it is overdue (isOverdueWithoutDriver). Order is kept.
 */
export const splitLiveTrips = <
  T extends {
    rawStatus?: string;
    status?: string;
    driverId?: string | null;
    serviceDate?: string | null;
    isApproved?: string | null;
  },
>(
  trips: readonly T[] | null | undefined,
  now: BusinessNow = businessNow(),
): LiveTripSections<T> => {
  const out: LiveTripSections<T> = { overdue: [], current: [] };
  for (const trip of trips ?? []) {
    if (!isLiveTrip(trip) && !isOverdueWithoutDriver(trip, now)) continue;
    (liveTripDay(trip.serviceDate, now).overdue ? out.overdue : out.current).push(trip);
  }
  return out;
};
