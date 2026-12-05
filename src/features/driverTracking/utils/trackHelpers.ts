import type { IDriverDutyLog } from "@/redux/api/driversApi";

/** Time window inside the selected day, as local `HH:mm` values. */
export interface TimeWindow {
  start: string;
  end: string;
}

export const WHOLE_DAY: TimeWindow = { start: "00:00", end: "23:59" };

const pad = (n: number) => String(n).padStart(2, "0");

/** Local calendar date as `YYYY-MM-DD`. */
export const toLocalYmd = (date: Date = new Date()): string =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

const parseYmd = (ymd: string): Date | null => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return Number.isNaN(d.getTime()) ? null : d;
};

export const shiftYmd = (ymd: string, days: number): string => {
  const d = parseYmd(ymd) ?? new Date();
  d.setDate(d.getDate() + days);
  return toLocalYmd(d);
};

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

/** Local start of the selected day. */
export const dayStart = (ymd: string): Date => parseYmd(ymd) ?? new Date(NaN);

/** Local end of the selected day (23:59:59.999), so a whole day stays under 24h. */
export const dayEnd = (ymd: string): Date => {
  const d = dayStart(ymd);
  d.setHours(23, 59, 59, 999);
  return d;
};

/**
 * Converts the date + time window to the request range. An end of 23:59 covers the
 * whole last minute. Returns null when the window is invalid or empty.
 */
export const windowToRange = (ymd: string, window: TimeWindow): { from: Date; to: Date } | null => {
  const base = parseYmd(ymd);
  const startMin = minutesOf(window.start);
  const endMin = minutesOf(window.end);
  if (!base || startMin == null || endMin == null) return null;
  const from = new Date(base);
  from.setHours(Math.floor(startMin / 60), startMin % 60, 0, 0);
  const to = new Date(base);
  if (endMin === 24 * 60 - 1) to.setHours(23, 59, 59, 999);
  else to.setHours(Math.floor(endMin / 60), endMin % 60, 0, 0);
  if (from.getTime() >= to.getTime()) return null;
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
}

/** Window covering [start, end] within the selected day, rounded outward to minutes. */
const clipToDay = (ymd: string, start: Date, end: Date): TimeWindow | null => {
  const ds = dayStart(ymd).getTime();
  const de = dayEnd(ymd).getTime();
  const s = Math.max(start.getTime(), ds);
  const e = Math.min(end.getTime(), de);
  if (!Number.isFinite(s) || !Number.isFinite(e) || s >= e) return null;
  const startMin = Math.floor((s - ds) / 60000);
  const endMin = Math.ceil((e - ds) / 60000);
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
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", hour12: true });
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
