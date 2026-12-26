/** The trips an alert named, each with its status at that time ("<id>.<status>,…"). */
export const parseNamedTrips = (value: string | null | undefined): Map<string, string> => {
  const named = new Map<string, string>();
  for (const part of (value ?? "").split(",")) {
    const m = /^([a-f\d]{24})(?:\.(.*))?$/i.exec(part.trim());
    if (m) named.set(m[1].toLowerCase(), m[2] ?? "");
  }
  return named;
};

export const isYmd = (value: string | null | undefined): value is string =>
  /^\d{4}-\d{2}-\d{2}$/.test(value ?? "") && !Number.isNaN(Date.parse(value as string));

const MERIDIEM = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i;

/** "02:15 PM" → minutes since midnight, for sorting; unknown times go last. */
export const pickupMinutes = (value?: string): number => {
  const m = MERIDIEM.exec((value ?? "").trim());
  if (!m) return Number.MAX_SAFE_INTEGER;
  return ((Number(m[1]) % 12) + (m[3].toUpperCase() === "PM" ? 12 : 0)) * 60 + Number(m[2]);
};
