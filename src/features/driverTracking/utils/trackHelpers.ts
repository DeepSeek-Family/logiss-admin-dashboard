import type { IDriverDutyLog } from "@/redux/api/driversApi";
import { BUSINESS_TIME_ZONE, businessNow } from "@/features/bookings/utils/businessTime";
import { formatUsDate } from "@/utils/helpers";

/*
 * Days and times on Driver Tracking are in the business time zone
 * (BUSINESS_TIME_ZONE, America/New_York), not the browser's. Before, "today"
 * 00:00-23:59 was the dispatcher's own day: from Dhaka (UTC+6) that is 2 PM the
 * day before to 2 PM in Virginia, so today's track missed the whole afternoon
 * and evening, and "yesterday" missed its morning.
 */

/** Time window inside the selected day, as business-zone `HH:mm` values. */
export interface TimeWindow {
  start: string;
  end: string;
}

export const WHOLE_DAY: TimeWindow = { start: "00:00", end: "23:59" };

const pad = (n: number) => String(n).padStart(2, "0");

/** Business-zone calendar date as `YYYY-MM-DD` (name kept for existing callers). */
export const toLocalYmd = (date: Date = new Date()): string => businessNow(date).ymd;

/** `YYYY-MM-DD` -> [year, month, day], or null. */
const ymdParts = (ymd: string): [number, number, number] | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const parts: [number, number, number] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const check = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return check.getUTCDate() === parts[2] ? parts : null;
};

/** Calendar arithmetic on a `YYYY-MM-DD` (no time zone involved). */
export const shiftYmd = (ymd: string, days: number): string => {
  const parts = ymdParts(ymd) ?? ymdParts(toLocalYmd())!;
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days));
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
};

/** Minutes the business zone is ahead of UTC at `instant` (negative in the US). */
const zoneOffsetMinutes = (instant: number): number => {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(instant));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour") % 24, get("minute"), get("second"));
  return Math.round((asUtc - Math.floor(instant / 1000) * 1000) / 60000);
};

/** The instant at wall-clock `minutes` after midnight of `ymd` in the business zone. */
const zonedInstant = (ymd: string, minutes: number): Date => {
  const parts = ymdParts(ymd);
  if (!parts) return new Date(NaN);
  const wall = Date.UTC(parts[0], parts[1] - 1, parts[2], 0, minutes);
  // Two passes settle the offset across a DST change.
  let instant = wall - zoneOffsetMinutes(wall) * 60000;
  instant = wall - zoneOffsetMinutes(instant) * 60000;
  return new Date(instant);
};

/** Wall-clock minutes since midnight of an instant in the business zone. */
const zonedMinutes = (instant: number): number => businessNow(new Date(instant)).minutes;

const minutesOf = (hhmm: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(hhmm);
  if (!m) return null;
  const minutes = Number(m[1]) * 60 + Number(m[2]);
  return minutes >= 0 && minutes < 24 * 60 ? minutes : null;
};

const hhmmOf = (minutes: number): string => {
  const clamped = Math.min(Math.max(minutes, 0), 24 * 60 - 1);
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
};

/** Start of the selected day in the business zone. */
export const dayStart = (ymd: string): Date => zonedInstant(ymd, 0);

/** End of the selected day in the business zone (just before the next midnight). */
export const dayEnd = (ymd: string): Date => new Date(zonedInstant(shiftYmd(ymd, 1), 0).getTime() - 1);

/** The server accepts at most 24 h per request (a 25 h DST day is cut by 1 ms+). */
const MAX_RANGE_MS = 24 * 60 * 60 * 1000;

/**
 * Converts the date + time window to the request range. An end of 23:59 covers the
 * whole last minute. Returns null when the window is invalid or empty.
 */
export const windowToRange = (ymd: string, window: TimeWindow): { from: Date; to: Date } | null => {
  const startMin = minutesOf(window.start);
  const endMin = minutesOf(window.end);
  if (!ymdParts(ymd) || startMin == null || endMin == null) return null;
  const from = zonedInstant(ymd, startMin);
  let to = endMin === 24 * 60 - 1 ? dayEnd(ymd) : zonedInstant(ymd, endMin);
  if (to.getTime() - from.getTime() >= MAX_RANGE_MS) {
    to = new Date(from.getTime() + MAX_RANGE_MS - 1);
  }
  if (Number.isNaN(from.getTime()) || from.getTime() >= to.getTime()) return null;
  return { from, to };
};

export interface DaySession {
  key: string;
  startTime: string;
  endTime: string | null;
  /** True while the driver is still on duty in this session. */
  open: boolean;
  /** Session clipped to the selected local day, rounded out to whole minutes. */
  window: TimeWindow;
  durationMs: number;
  /** Began before the selected day: "12/19/2026", else "". */
  startedOn: string;
  /** Still open after more hours than a shift has: sign-off was probably missed. */
  stale: boolean;
}

/** Longer than any planned shift. */
export const STALE_SESSION_MS = 16 * 60 * 60 * 1000;

/** Window covering [start, end] within the selected day, rounded outward to minutes. */
const clipToDay = (ymd: string, start: Date, end: Date): TimeWindow | null => {
  const ds = dayStart(ymd).getTime();
  const de = dayEnd(ymd).getTime();
  const s = Math.max(start.getTime(), ds);
  const e = Math.min(end.getTime(), de);
  if (!Number.isFinite(s) || !Number.isFinite(e) || s >= e) return null;
  // Wall-clock minutes in the business zone (right on DST days too).
  const startMin = s <= ds ? 0 : zonedMinutes(s);
  const endMin = e >= de ? 24 * 60 - 1 : zonedMinutes(e) + (e % 60000 ? 1 : 0);
  return { start: hhmmOf(startMin), end: hhmmOf(endMin) };
};

/**
 * Duty sessions that overlap the selected local day. Logs are keyed by the server's
 * calendar date, so neighbouring days are fetched too and filtered here.
 */
export const sessionsForDay = (logs: IDriverDutyLog[], ymd: string, now: Date): DaySession[] => {
  const seen = new Set<string>();
  const sessions: DaySession[] = [];
  logs.forEach((log) => {
    (log.sessions || []).forEach((session) => {
      const start = new Date(session.startTime);
      if (Number.isNaN(start.getTime())) return;
      const open = !session.endTime;
      const end = session.endTime ? new Date(session.endTime) : now;
      if (Number.isNaN(end.getTime())) return;
      const window = clipToDay(ymd, start, end);
      if (!window) return;
      const key = `${session.startTime}|${session.endTime ?? "open"}`;
      if (seen.has(key)) return;
      seen.add(key);
      sessions.push({
        key,
        startTime: session.startTime,
        endTime: session.endTime,
        open,
        window,
        durationMs: Math.max(0, end.getTime() - start.getTime()),
        startedOn: businessNow(start).ymd < ymd ? formatUsDate(businessNow(start).ymd) : "",
        stale: open && now.getTime() - start.getTime() > STALE_SESSION_MS,
      });
    });
  });
  return sessions.sort((a, b) => a.startTime.localeCompare(b.startTime));
};

/** First duty start to last duty end within the day, or null without sessions. */
export const dutySpanWindow = (sessions: DaySession[]): TimeWindow | null => {
  if (!sessions.length) return null;
  const start = sessions.reduce((min, s) => (s.window.start < min ? s.window.start : min), "99:99");
  const end = sessions.reduce((max, s) => (s.window.end > max ? s.window.end : max), "00:00");
  return start < end ? { start, end } : null;
};

export const sameWindow = (a: TimeWindow | null, b: TimeWindow | null): boolean =>
  Boolean(a && b && a.start === b.start && a.end === b.end);

/** `15:00` -> `3:00 PM`. */
export const formatHhmm = (hhmm: string): string => {
  const minutes = minutesOf(hhmm);
  if (minutes == null) return hhmm;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  return `${h % 12 || 12}:${pad(m)} ${suffix}`;
};

export const formatPointTime = (iso: string | null | undefined): string => {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleTimeString("en-US", {
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: BUSINESS_TIME_ZONE,
  });
};

export const formatMph = (mph: number | null | undefined, digits = 1): string =>
  mph == null || !Number.isFinite(mph) ? "—" : `${mph.toFixed(digits)} mph`;

export const formatMiles = (miles: number | null | undefined): string =>
  miles == null || !Number.isFinite(miles) ? "—" : `${miles.toFixed(1)} mi`;

export const formatLatLng = (lat: number, lng: number): string =>
  `${lat.toFixed(5)}, ${lng.toFixed(5)}`;

export const googleMapsPointUrl = (lat: number, lng: number): string =>
  `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;

/** Tailwind classes for a speed chip. */
export const speedTone = (mph: number | null | undefined): string => {
  if (mph == null || !Number.isFinite(mph) || mph < 1) return "bg-bg text-ink-4 border-line-2";
  if (mph < 35) return "bg-accent-light text-accent border-accent/20";
  if (mph < 60) return "bg-primary-light text-primary border-primary/20";
  return "bg-warning-light text-warning-dark border-warning/20";
};
