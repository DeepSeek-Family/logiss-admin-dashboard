import type { ILiveDriver } from "@/redux/api/driverTrackingApi";
import type { TripActivity } from "@/redux/api/tripActivityApi";
import { tripActivityMeta } from "@/features/adminDashboard/utils/tripActivityHelpers";
import { formatTime } from "@/utils/helpers";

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
