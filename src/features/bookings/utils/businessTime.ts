/**
 * Booking times are wall-clock times in the business time zone (the backend's
 * BUSINESS_TIME_ZONE, Virginia), not the browser's. A dispatcher working from
 * another time zone must see "now" in that zone, or a past pickup looks fine
 * (and a fine one looks past).
 */
export const BUSINESS_TIME_ZONE: string =
  (import.meta.env?.VITE_BUSINESS_TIME_ZONE as string | undefined)?.trim() || "America/New_York";

/** Time zones a Funding Source can operate in (Funding Source setup). */
export const US_TIME_ZONES: { id: string; label: string }[] = [
  { id: "America/New_York", label: "Eastern (New York)" },
  { id: "America/Chicago", label: "Central (Chicago)" },
  { id: "America/Denver", label: "Mountain (Denver)" },
  { id: "America/Phoenix", label: "Mountain, no DST (Phoenix)" },
  { id: "America/Los_Angeles", label: "Pacific (Los Angeles)" },
  { id: "America/Anchorage", label: "Alaska (Anchorage)" },
  { id: "Pacific/Honolulu", label: "Hawaii (Honolulu)" },
];

/** "Eastern time", "Central time"… for a booking's Funding Source time zone. */
export const timeZoneLabel = (zone: string = BUSINESS_TIME_ZONE): string => {
  const known = US_TIME_ZONES.find((z) => z.id === zone);
  return known ? `${known.label.split(" (")[0].split(",")[0]} time` : zone;
};

export const BUSINESS_TIME_LABEL = timeZoneLabel(BUSINESS_TIME_ZONE);

export interface BusinessNow {
  /** Calendar day in the business zone, "YYYY-MM-DD". */
  ymd: string;
  /** Minutes since midnight in the business zone. */
  minutes: number;
  /** "4:31 AM, Dec 14" */
  label: string;
}

export function businessNow(at: Date = new Date(), timeZone = BUSINESS_TIME_ZONE): BusinessNow {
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
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  const label = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
    month: "short",
    day: "numeric",
  })
    .formatToParts(at)
    .reduce(
      (acc, p) => {
        if (p.type === "month" || p.type === "day") acc.date.push(p.value);
        else if (p.type === "hour" || p.type === "minute" || p.type === "dayPeriod")
          acc.time.push(p.value);
        return acc;
      },
      { date: [] as string[], time: [] as string[] },
    );
  const [h, m, period] = label.time;
  return {
    ymd: `${get("year")}-${get("month")}-${get("day")}`,
    minutes: hour * 60 + minute,
    label: `${h}:${m} ${period ?? ""}`.trim() + `, ${get("month")}/${get("day")}/${get("year")}`,
  };
}

const hhmmToMinutes = (value: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) return null;
  return h * 60 + min;
};

/**
 * Minutes from now until serviceYmd at hhmm (business wall clock); negative
 * when that moment is over. Null when the date or time can't be read.
 */
export function minutesUntil(serviceYmd: string, hhmm: string, now: BusinessNow): number | null {
  const mins = hhmmToMinutes(hhmm);
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(serviceYmd);
  const n = /^(\d{4})-(\d{2})-(\d{2})$/.exec(now.ymd);
  if (mins == null || !d || !n) return null;
  const dayDiff =
    (Date.UTC(+d[1], +d[2] - 1, +d[3]) - Date.UTC(+n[1], +n[2] - 1, +n[3])) / 86_400_000;
  return dayDiff * 1440 + mins - now.minutes;
}
