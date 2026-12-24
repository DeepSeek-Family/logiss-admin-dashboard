import { isVehicleMatch } from "./helpers";
import { estimateTripDurationMinutes as estDur } from "@/features/tripHistory/utils/dateTime";

// ── Geo/time proxies (used when a trip has no coordinates) ───────────
// City/area = segment after the first comma ("5400 Midlothian Tpke, Richmond" → "richmond").
const area = (addr?: string): string => {
  const p = String(addr || "").split(",");
  return (p.length >= 2 ? p[1] : p[0] || "").trim().toLowerCase();
};
type LngLat = [number, number];
const point = (raw: unknown): LngLat | null => {
  if (!Array.isArray(raw) || raw.length < 2) return null;
  const [lng, lat] = raw.map(Number);
  return Number.isFinite(lng) &&
    Number.isFinite(lat) &&
    Math.abs(lat) <= 90 &&
    (lng !== 0 || lat !== 0)
    ? [lng, lat]
    : null;
};
/** Straight line scaled to roads, like the server's ranking (booking.driverRank). */
const roadMiles = (a: LngLat | null, b: LngLat | null): number | null => {
  if (!a || !b) return null;
  const rad = (d: number) => (d * Math.PI) / 180;
  const h =
    Math.sin(rad(b[1] - a[1]) / 2) ** 2 +
    Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 3958.8 * 2 * Math.asin(Math.min(1, Math.sqrt(h))) * 1.3;
};
const sameDay = (a: string, b: string) => {
  if (!a || !b) return false;
  const x = new Date(a),
    y = new Date(b);
  return (
    x.getFullYear() === y.getFullYear() &&
    x.getMonth() === y.getMonth() &&
    x.getDate() === y.getDate()
  );
};

/** Assumed when a place is unknown, as on the server: neither best nor worst. */
const UNKNOWN_EMPTY_MILES = 15;

const ACTIVE = ["assigned", "confirmed", "dispatched", "en_route", "in_trip", "arrived"];

export interface DriverSuggestion {
  driver: any;
  score: number; // lower = better
  conflict: boolean; // hard time-window overlap
  hasVehicle: boolean;
  fit: boolean; // has a vehicle, and it matches the rider
  sameArea: boolean; // route-efficient continuation
  gapMin: number; // slack to nearest same-day trip (Infinity = none)
  loadMiles: number; // miles already on the driver's day
  hasDay: boolean;
  /** Empty miles to this pickup (previous drop-off, else the depot); null = unknown. */
  toPickupMiles: number | null;
  recommended: boolean;
  tags: string[]; // compact reasons for the UI
}

const canTake = (s: Pick<DriverSuggestion, "conflict" | "fit">) => s.fit && !s.conflict;

/**
 * Rank every driver for a trip using real operational signals — availability,
 * vehicle fit, time-overlap conflict, route-area continuity (deadhead), schedule
 * slack, and the day's mileage/workload. A driver who can take the trip (own
 * vehicle that fits, no conflict) is above one who cannot, then on duty above
 * off duty, then the lower score. The single source of
 * truth shared by the inline picker, Auto-Assign, and the AI suggestions panel.
 */
export function suggestDrivers(trip: any, drivers: any[], allTrips: any[]): DriverSuggestion[] {
  const myStart = new Date(trip.scheduledTime).getTime();
  const myEnd = myStart + estDur(trip) * 60000;
  const myPickupArea = area(trip.pickup);
  const myDropArea = area(trip.dropoff);

  const scored = (drivers || [])
    .map((d: any): DriverSuggestion => {
      const others = (allTrips || []).filter(
        (t: any) =>
          String(t.driverId) === String(d.id) &&
          t.id !== trip.id &&
          ACTIVE.includes(t.status) &&
          sameDay(t.scheduledTime, trip.scheduledTime),
      );

      let conflict = false;
      let gapMin = Infinity;
      let loadMiles = 0;
      let origin = point(d.vehicle?.depotLocation);
      let prevDropArea = "";
      let nextPickArea = "";
      let prevEndDelta = Infinity;
      let nextStartDelta = Infinity;

      others.forEach((o: any) => {
        loadMiles += Number(o.miles) || 0;
        const os = new Date(o.scheduledTime).getTime();
        const oEnd = os + estDur(o) * 60000;
        if (myStart < oEnd && os < myEnd) conflict = true;
        const sep = myStart >= oEnd ? myStart - oEnd : os >= myEnd ? os - myEnd : 0;
        gapMin = Math.min(gapMin, sep / 60000);
        if (oEnd <= myStart && myStart - oEnd < prevEndDelta) {
          prevEndDelta = myStart - oEnd;
          prevDropArea = area(o.dropoff);
          origin = point(o.dropOffLocationRaw);
        }
        if (os >= myEnd && os - myEnd < nextStartDelta) {
          nextStartDelta = os - myEnd;
          nextPickArea = area(o.pickup);
        }
      });

      const hasVehicle = Boolean(d.vehicle);
      const fit = hasVehicle && isVehicleMatch(d, trip);
      const hasDay = others.length > 0;
      const sameArea =
        (!!prevDropArea && !!myPickupArea && prevDropArea === myPickupArea) ||
        (!!nextPickArea && !!myDropArea && nextPickArea === myDropArea);

      const toPickupMiles = roadMiles(origin, point(trip.pickupLocationRaw));

      let score = 0;
      if (conflict) score += 50;
      if (!fit) score += 40;
      if (hasDay) {
        if (toPickupMiles == null) score += sameArea ? -12 : 8;
        if (!conflict && gapMin < 20) score += 8;
        score += Math.min(loadMiles * 0.05, 6);
      } else {
        score += 2;
      }

      score += Math.min(toPickupMiles ?? UNKNOWN_EMPTY_MILES, 30) - 12;

      return {
        driver: d,
        score,
        conflict,
        hasVehicle,
        fit,
        sameArea,
        gapMin,
        loadMiles,
        hasDay,
        toPickupMiles,
        recommended: false,
        tags: [],
      };
    })
    .sort(
      (a, b) =>
        Number(canTake(b)) - Number(canTake(a)) ||
        Number(Boolean(b.driver.onDuty)) - Number(Boolean(a.driver.onDuty)) ||
        a.score - b.score ||
        (a.driver.name || "").localeCompare(b.driver.name || ""),
    );

  const top = scored.find((s) => s.driver.onDuty && !s.conflict && s.fit);
  if (top) top.recommended = true;

  scored.forEach((s) => {
    const tags: string[] = [];
    if (s.recommended) tags.push("★ best");
    if (!s.driver.onDuty) tags.push("off-duty");
    if (s.conflict) tags.push("⚠ busy");
    if (!s.fit) tags.push(s.hasVehicle ? "⚠ vehicle" : "⚠ no vehicle");
    if (s.driver.onDuty && !s.conflict) {
      if (s.toPickupMiles != null) tags.push(`${s.toPickupMiles.toFixed(1)} mi to pickup`);
      else if (s.sameArea) tags.push("same area");
      else if (s.hasDay) tags.push("cross-town");
      if (!s.hasDay) tags.push("open");
      else if (isFinite(s.gapMin) && s.gapMin >= 20 && s.gapMin < 600)
        tags.push(`${Math.round(s.gapMin)}m gap`);
    }
    s.tags = tags;
  });

  return scored;
}

/** The single best *viable* driver (on-duty, no conflict, vehicle fit) or null. */
export function bestDriver(trip: any, drivers: any[], allTrips: any[]): DriverSuggestion | null {
  const ranked = suggestDrivers(trip, drivers, allTrips);
  return ranked.find((s) => s.recommended) || null;
}
