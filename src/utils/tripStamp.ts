import { BUSINESS_TIME_ZONE } from "@/features/bookings/utils/businessTime";

/**
 * Driver trip stamps (arrived, picked up, dropped off, no-show) are saved as
 * "yyyy-MM-dd HH:mm:ss" with no zone, and the value is UTC. The dashboard shows
 * and edits them in the business time zone, the same time the exports print.
 */
const STAMP = /^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?(?:\.\d+)?$/;
const pad = (n: number) => String(n).padStart(2, "0");

/** The instant of a saved stamp; an ISO value with its own zone is kept as is. */
export const tripStampInstant = (value: unknown): Date | null => {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const text = String(value).trim();
  const m = STAMP.exec(text);
  const at = m
    ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)))
    : /^\d{4}-\d{2}-\d{2}T/.test(text)
      ? new Date(text)
      : new Date(NaN);
  return Number.isNaN(at.getTime()) ? null : at;
};

/** "yyyy-MM-ddTHH:mm" on the wall clock of a zone. */
export const instantToWall = (at: Date, timeZone: string = BUSINESS_TIME_ZONE): string => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}T${pad(Number(get("hour")) % 24)}:${get("minute")}`;
};

/** The instant of a "yyyy-MM-ddTHH:mm" wall-clock time in a zone. */
export const wallToInstant = (wall: string, timeZone: string = BUSINESS_TIME_ZONE): Date | null => {
  const target = tripStampInstant(wall);
  if (!target || !STAMP.test(wall.trim())) return null;
  const offset = (at: number) =>
    (tripStampInstant(instantToWall(new Date(at), timeZone)) as Date).getTime() -
    Math.floor(at / 60_000) * 60_000;
  // Two passes settle the offset across a DST change.
  let at = target.getTime() - offset(target.getTime());
  at = target.getTime() - offset(at);
  return new Date(at);
};

/** Saved stamp → value for a date + time field, on the business wall clock. */
export const stampToWall = (value: unknown): string => {
  const at = tripStampInstant(value);
  return at ? instantToWall(at) : "";
};

/** Date + time field (business wall clock) → the saved UTC stamp, "" when empty. */
export const wallToStamp = (wall: string): string => {
  const at = wall ? wallToInstant(wall) : null;
  return at ? at.toISOString().slice(0, 19).replace("T", " ") : "";
};

/** "12/24/2026, 4:08 PM EST" */
export const formatInstantWithZone = (
  value: unknown,
  timeZone: string = BUSINESS_TIME_ZONE,
): string => {
  const at = tripStampInstant(value);
  if (!at) return "";
  return at
    .toLocaleString("en-US", {
      timeZone,
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    })
    .replace(/\u202f/g, " ");
};

/** Booking fields saved as UTC stamps (audit lines, System Logs). */
export const TRIP_STAMP_FIELDS = new Set([
  "driverArrivedAt",
  "driverPicupAt",
  "driverDropOffAt",
  "noShowAt",
]);
