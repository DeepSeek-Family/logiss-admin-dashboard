/**
 * Business time zone for event times (submitted, audit, logs). Same default
 * as the booking form (Eastern); never the browser's zone, so staff abroad
 * see the time the client sees.
 */
const DEFAULT_TIME_ZONE: string =
  (import.meta.env?.VITE_BUSINESS_TIME_ZONE as string | undefined)?.trim() || "America/New_York";

const parseLocalYmd = (value: string): Date | null => {
  const ymd = value.trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!ymd) return null;
  return new Date(Number(ymd[1]), Number(ymd[2]) - 1, Number(ymd[3]));
};

/**
 * Time of day as "3:37 AM". An instant (ISO timestamp, epoch, Date) is shown
 * in the business time zone (Eastern), never the browser's. A wall-clock
 * string ("9:15 AM") is returned as typed, unshifted.
 */
export const formatTime = (
  iso: string | number | Date | null | undefined,
  timeZone: string = DEFAULT_TIME_ZONE,
): string => {
  if (!iso) return "";
  if (typeof iso === "string" && /^\d{1,2}:\d{2}(?::\d{2})?\s*(AM|PM)$/i.test(iso.trim())) {
    return iso.trim().replace(/\s+/g, " ");
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return typeof iso === "string" ? iso : "";
  const opts: Intl.DateTimeFormatOptions = { hour: "numeric", minute: "2-digit", hour12: true };
  try {
    return d.toLocaleTimeString("en-US", { ...opts, timeZone });
  } catch {
    return d.toLocaleTimeString("en-US", { ...opts, timeZone: DEFAULT_TIME_ZONE });
  }
};

/**
 * "8:45 AM" of a trip's `scheduledTime`. That value is built from the booked
 * date and time on the browser's own clock, so it is read back on it;
 * formatTime moved it to Eastern (8:45 AM read 9:45 PM in a Dhaka browser).
 */
export const formatWallClock = (iso: string | number | Date | null | undefined): string => {
  const d = iso ? new Date(iso) : null;
  return d && !Number.isNaN(d.getTime())
    ? `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, "0")} ${d.getHours() >= 12 ? "PM" : "AM"}`
    : "";
};

/** Short date for lists: MM/DD/YYYY (client: US numeric dates everywhere). */
export const formatShortDate = (iso: string | number | Date | null | undefined): string =>
  formatUsDate(iso);

/**
 * US date for display: MM/DD/YYYY. A "YYYY-MM-DD…" string keeps its calendar
 * day (never shifted by the browser time zone). The API keeps using YYYY-MM-DD.
 */
export const formatUsDate = (iso: string | number | Date | null | undefined): string => {
  if (!iso) return "";
  const us = (d: Date) =>
    d.toLocaleDateString("en-US", { month: "2-digit", day: "2-digit", year: "numeric" });
  if (typeof iso === "string") {
    const local = parseLocalYmd(iso);
    if (local) return us(local);
  }
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return typeof iso === "string" ? iso : "";
  return us(d);
};

/** "MM/DD/YYYY" typed by a user → "YYYY-MM-DD", or "" when it is not a real date. */
export const usDateToYmd = (text: string): string => {
  const m = text.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return "";
  const [month, day, year] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(year, month - 1, day);
  if (d.getFullYear() !== year || d.getMonth() !== month - 1 || d.getDate() !== day) return "";
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

/** An instant as "12/15/2026, 3:04 PM EST" in the business (or given) time zone. */
export const formatUsDateTime = (
  iso: string | number | Date | null | undefined,
  timeZone: string = DEFAULT_TIME_ZONE,
): string => {
  if (!iso) return "";
  const d = iso instanceof Date ? iso : new Date(iso);
  if (Number.isNaN(d.getTime())) return typeof iso === "string" ? iso : "";
  try {
    return d.toLocaleString("en-US", {
      timeZone,
      month: "2-digit",
      day: "2-digit",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
    });
  } catch {
    // Unknown zone name: fall back to the default zone.
    return formatUsDateTime(d, DEFAULT_TIME_ZONE);
  }
};

export const formatDateTime = (iso: string | number | Date | null | undefined): string =>
  formatUsDateTime(iso);

export const timeAgo = (iso: string | number | Date | null | undefined): string => {
  if (!iso) return "just now";
  const now = new Date();
  const past = new Date(iso);
  const diffInMs = now.getTime() - past.getTime();
  const diffInMins = Math.floor(diffInMs / 60000);
  const diffInHours = Math.floor(diffInMins / 60);
  const diffInDays = Math.floor(diffInHours / 24);

  if (diffInMins < 1) return "just now";
  if (diffInMins < 60) return `${diffInMins}m ago`;
  if (diffInHours < 24) return `${diffInHours}h ago`;
  return `${diffInDays}d ago`;
};

export const tripTypeLabel = (type: string): string => {
  const map: Record<string, string> = {
    round_trip: "Round Trip",
    "round-trip": "Round Trip",
    one_way: "One Way",
    "one-way": "One Way",
  };
  return map[type] || type;
};

export const money = (n: number): string => {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(n);
};

export const formatTripId = (id?: string | number | null): string => {
  if (!id) return "#LOGISS-000000";
  const str = String(id).trim();
  if (str.toUpperCase().startsWith("#LOGISS-")) {
    return str;
  }
  const cleanId = str.replace(/^#/, "");
  const stripped = cleanId.replace(/^LOGISS-?/i, "");
  const last6 = (stripped.slice(-6) || "000000").toUpperCase();
  return `#LOGISS-${last6}`;
};

/**
 * A star rating for display: "★ 4.8", or "-" when there is none (never a
 * star with no value). QA round 6 #14.
 */
export const ratingLabel = (value: unknown): string => {
  if (value == null || (typeof value === "string" && !value.trim())) return "-";
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "-";
  return `★ ${Number.isInteger(n) ? n.toFixed(1) : String(Math.round(n * 10) / 10)}`;
};
