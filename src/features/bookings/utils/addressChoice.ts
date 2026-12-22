/**
 * QA 2026-12-22 Bug 2: choosing another drop-off (or pickup) must move the
 * trip's point, drop the old driving route and drop the old quote, so the map,
 * miles and price are worked out again for the new place. Pure helpers, so the
 * rules can be unit tested without React.
 */

/** Booking-form point: [latitude, longitude] (the server stores [lng, lat]). */
export type FormPair = [number, number];
export type TripGps = { pickup?: FormPair; dropoff?: FormPair };
export type TripField = keyof TripGps;
export type LatLng = { lat: number; lng: number };

/** Map route state the form uses; `pointsKey` says which points it was measured for. */
export type RouteSelectionState = {
  status: "idle" | "loading" | "ready" | "unavailable";
  outbound: number | null;
  return: number | null;
  outboundMinutes?: number | null;
  pointsKey?: string;
};

const isFormPair = (value: unknown): value is FormPair =>
  Array.isArray(value) &&
  value.length === 2 &&
  value.every((n) => typeof n === "number" && Number.isFinite(n)) &&
  Math.abs(value[0]) <= 90 &&
  Math.abs(value[1]) <= 180;

/**
 * Trip points after an address is chosen for `field`. Known coordinates
 * replace the old ones; without them (typed text, or a recent address whose
 * saved point can't be trusted) the old point is dropped so the text is looked
 * up again. The old point is never kept for new text.
 */
export const chooseTripAddress = (
  gps: TripGps,
  field: TripField,
  coords: FormPair | null | undefined,
): TripGps => ({
  ...gps,
  [field]: isFormPair(coords) ? ([coords[0], coords[1]] as FormPair) : undefined,
});

const pointKey = (p?: LatLng | null) => (p ? `${p.lat.toFixed(6)},${p.lng.toFixed(6)}` : "");

/** Identifies the route's points: pickup | stop | drop-off. */
export const routePointsKey = (pickup?: LatLng | null, stop?: LatLng | null, dropoff?: LatLng | null) =>
  `${pointKey(pickup)}|${pointKey(stop)}|${pointKey(dropoff)}`;

/**
 * The map's route only while it belongs to the current points. A route
 * measured for the previous drop-off counts as "loading" (nothing to price or
 * bill yet), so its miles and drive time are never sent for the new address.
 */
export const routeForPoints = (
  selection: RouteSelectionState,
  currentKey: string,
  hasPoints: boolean,
): RouteSelectionState => {
  if (selection.pointsKey === currentKey) return selection;
  return {
    status: hasPoints ? "loading" : "idle",
    outbound: null,
    return: null,
    outboundMinutes: null,
    pointsKey: currentKey,
  };
};

/**
 * Everything a quote is priced from. When it changes the shown price is
 * dropped, and a quote that comes back for an older key is ignored.
 */
export const quoteInputsKey = (inputs: {
  pickup: string;
  dropoff: string;
  stops: string[];
  gps: TripGps;
  stopsGps: (FormPair | undefined)[];
  routeOutbound: number | null;
  routeReturn: number | null;
  other: unknown[];
}) =>
  JSON.stringify([
    inputs.pickup.trim(),
    inputs.dropoff.trim(),
    inputs.stops,
    inputs.gps.pickup ?? null,
    inputs.gps.dropoff ?? null,
    inputs.stopsGps.map((s) => s ?? null),
    inputs.routeOutbound,
    inputs.routeReturn,
    inputs.other,
  ]);

const normalizeAddress = (address: string) =>
  address
    .toLowerCase()
    .replace(/[.,;#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** Rough metres between two [lng, lat] points (fine at these distances). */
const metresBetween = (a: number[], b: number[]) => {
  const toRad = Math.PI / 180;
  const x = (b[0] - a[0]) * toRad * Math.cos(((a[1] + b[1]) / 2) * toRad);
  const y = (b[1] - a[1]) * toRad;
  return Math.sqrt(x * x + y * y) * 6371000;
};

/** Two different addresses closer than this share one saved point. */
export const SHARED_POINT_METRES = 15;

/**
 * Recent addresses whose saved point is also saved for a different address
 * (e.g. "6501 Iron Bridge Rd" and "11400 Huguenot Rd" both at one point, as in
 * QA 2026-12-22). One of them is wrong and we can't tell which, so neither
 * point is used: the address text is looked up again instead.
 * Returns the indexes of those rows.
 */
export const sharedPointRows = (rows: { address: string; location: unknown }[]): Set<number> => {
  const out = new Set<number>();
  const points = rows.map((row) =>
    Array.isArray(row.location) &&
    row.location.length === 2 &&
    row.location.every((n) => typeof n === "number" && Number.isFinite(n))
      ? (row.location as number[])
      : null,
  );
  const keys = rows.map((row) => normalizeAddress(String(row.address ?? "")));
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = points[i];
      const b = points[j];
      if (!a || !b || keys[i] === keys[j]) continue;
      if (metresBetween(a, b) < SHARED_POINT_METRES) {
        out.add(i);
        out.add(j);
      }
    }
  }
  return out;
};

/** Form pairs are [lat, lng]; metresBetween takes [lng, lat]. */
const metresBetweenFormPairs = (a: FormPair, b: FormPair) =>
  metresBetween([a[1], a[0]], [b[1], b[0]]);

/**
 * QA round 3 (R3-1): a saved recent point further than this from where its
 * own address text is found is not used (same building / entrance stays).
 */
export const RECENT_POINT_TOLERANCE_METRES = 200;

const COUNTRY_WORDS = new Set(["usa", "us", "united", "states"]);
const addressTokens = (address: string) =>
  normalizeAddress(address)
    .split(" ")
    .filter((token) => token && !COUNTRY_WORDS.has(token));

const isSubsequence = (short: string[], long: string[]) => {
  let i = 0;
  for (const token of long) if (i < short.length && token === short[i]) i += 1;
  return i === short.length;
};

/**
 * Same street address, allowing one text to leave parts out: "6501 Iron
 * Bridge Rd" / "6501 Iron Bridge Rd, North Chesterfield, VA, USA" /
 * "... VA 23234, USA". The house number (first word) must be the same.
 */
export const sameStreetAddress = (a: string, b: string): boolean => {
  const ta = addressTokens(a);
  const tb = addressTokens(b);
  if (!ta.length || !tb.length || ta[0] !== tb[0]) return false;
  return ta.length <= tb.length ? isSubsequence(ta, tb) : isSubsequence(tb, ta);
};

/**
 * The address-search suggestion that is this recent address, or null when
 * none is, or when several could be (a short text found in two towns): a
 * guess must never move a billed point.
 */
export const suggestionForAddress = <T extends { text: string }>(
  address: string,
  suggestions: T[],
): T | null => {
  const matches = suggestions.filter((s) => sameStreetAddress(address, s.text));
  if (matches.length <= 1) return matches[0] ?? null;
  // Several: only one the full address text spells out completely.
  const own = addressTokens(address);
  const exact = matches.filter((s) => isSubsequence(addressTokens(s.text), own));
  return exact.length === 1 ? exact[0] : null;
};

export type RecentPointSource = "stored" | "lookup" | "none";

/**
 * Point to use for a recent-address chip (QA round 3, R3-1: the same chip gave
 * 4.40 mi, then 7.02 mi with the pin in the wrong place).
 *
 * `sharedPointRows` alone can't be relied on: a row with a wrong saved point
 * is only flagged while another row has the same point, so it reads as
 * healthy again once that other row is saved correctly or leaves the list.
 * The saved point is therefore compared with where the address text itself is
 * found (`lookedUp`, [lat, lng]):
 *  - close to it                     -> saved point (kept as picked);
 *  - far from it, flagged or missing -> the looked-up point;
 *  - nothing found                   -> saved point unless flagged / invalid,
 *                                       else none (the form looks the text up).
 */
export const resolveRecentPoint = (input: {
  stored: FormPair | null | undefined;
  flagged: boolean;
  lookedUp: FormPair | null | undefined;
}): { coords: FormPair | null; source: RecentPointSource } => {
  const stored = isFormPair(input.stored) && !input.flagged ? input.stored : null;
  const lookedUp = isFormPair(input.lookedUp) ? input.lookedUp : null;
  if (!lookedUp) {
    return stored ? { coords: stored, source: "stored" } : { coords: null, source: "none" };
  }
  if (stored && metresBetweenFormPairs(stored, lookedUp) <= RECENT_POINT_TOLERANCE_METRES) {
    return { coords: stored, source: "stored" };
  }
  return { coords: lookedUp, source: "lookup" };
};

/**
 * Points found for typed text (Show Price looks them up) fill only what is
 * still missing, and only while the field still shows the text that was
 * looked up: a point for the previous text is never attached to new text.
 */
export const fillMissingPoints = (
  gps: TripGps,
  found: { pickup?: FormPair | null; dropoff?: FormPair | null },
  stillCurrent: { pickup: boolean; dropoff: boolean },
): TripGps => ({
  pickup: gps.pickup || (stillCurrent.pickup && isFormPair(found.pickup) ? found.pickup : undefined),
  dropoff:
    gps.dropoff || (stillCurrent.dropoff && isFormPair(found.dropoff) ? found.dropoff : undefined),
});

/**
 * Rows whose saved point must not be used as is: the server marked it
 * (`locationTrusted: false`) or two different addresses share it here.
 */
export const untrustedRecentRows = <T extends { address: string; location: unknown; locationTrusted?: boolean }>(
  rows: T[],
): Set<T> => {
  const shared = sharedPointRows(rows);
  return new Set(rows.filter((row, i) => shared.has(i) || row.locationTrusted === false));
};
