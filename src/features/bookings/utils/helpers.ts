import type {
  IBooking,
  IBookingDriver,
  IBookingPricingLeg,
  IBookingUser,
  IBookingVehicle,
  IMobilityRequirement,
} from "@/redux/api/bookingApi";
import { formatTripId } from "@/utils/helpers";
import { formatInstantWithZone, TRIP_STAMP_FIELDS } from "@/utils/tripStamp";
import { formatRiderName } from "@/shared/utils/riderName";

/**
 * Trip number as shown to people: the server's `tripNumber` ("LOGISS-30D8E3")
 * when the booking has one, else the same number derived from the id.
 */
export const tripRef = (
  trip?: { tripNumber?: string | null; id?: string | number | null; _id?: string | null } | null,
): string => {
  const n = typeof trip?.tripNumber === "string" ? trip.tripNumber.trim() : "";
  if (n) return n.startsWith("#") ? n : `#${n}`;
  return formatTripId(trip?.id || trip?._id);
};

/** Booking vehicle, normalised; null when the server says none (or sends nothing usable). */
const mapBookingVehicle = (v: IBookingVehicle | null | undefined) => {
  if (!v || typeof v !== "object") return null;
  const s = (x: unknown) => vehicleText(x);
  const out = { make: s(v.make), model: s(v.model), color: s(v.color), plate: s(v.plate) };
  // QA 2026-12-22 bug 6: an empty vehicle object is "no vehicle" (same rule as the server).
  return out.make || out.model || out.plate ? out : null;
};

/** Trimmed vehicle field; placeholders ("—", "·", "-") count as empty. */
const vehicleText = (x: unknown): string => {
  const t = typeof x === "string" ? x.trim() : "";
  return /^[—·\-–]*$/.test(t) ? "" : t;
};

export type TripVehicleDisplay = {
  /** "awaiting" = no driver yet; "none" = driver without a vehicle on file. */
  state: "assigned" | "awaiting" | "none";
  /** Main line: "White Toyota Sienna", "Awaiting assignment" or "No vehicle on file". */
  label: string;
  plate: string;
  /** Vehicle type from the driver's record, when known. */
  type: string;
};

/**
 * QA 2026-12-22 (C): what vehicle to show for a trip — never a made-up one.
 * `trip.vehicle` (server) wins; `null` there means "no vehicle yet". Older
 * servers send no field, then the assigned driver's vehicle is used.
 */
export const tripVehicleDisplay = (
  trip: { vehicle?: ReturnType<typeof mapBookingVehicle> | undefined; driverId?: unknown } | null | undefined,
  driver?: { vehicle?: { make?: string; model?: string; plate?: string; type?: string } | null } | null,
): TripVehicleDisplay => {
  const hasDriver = Boolean(trip ? trip.driverId : driver);
  if (!hasDriver) return { state: "awaiting", label: "Awaiting assignment", plate: "", type: "" };
  const tv = trip?.vehicle;
  if (tv) {
    const label = [tv.color, tv.make, tv.model].filter(Boolean).join(" ");
    return { state: "assigned", label, plate: tv.plate, type: driver?.vehicle?.type?.trim() || "" };
  }
  const dv = trip && trip.vehicle === null ? null : driver?.vehicle;
  const make = vehicleText(dv?.make);
  const model = vehicleText(dv?.model);
  const plate = vehicleText(dv?.plate);
  // QA 2026-12-22 bug 6: a vehicle with no make / model / plate is no vehicle
  // (it showed a bare "·").
  if (!dv || !(make || model || plate)) return NO_VEHICLE;
  const label = [make, model].filter(Boolean).join(" ");
  return { state: "assigned", label, plate, type: vehicleText(dv.type) };
};

const NO_VEHICLE: TripVehicleDisplay = { state: "none", label: "No vehicle on file", plate: "", type: "" };

/**
 * One line of vehicle text from `tripVehicleDisplay`: the chosen parts joined
 * with " · ", or the state's label ("Awaiting assignment" / "No vehicle on
 * file"). Never empty and never a bare separator.
 */
export const tripVehicleLine = (
  v: TripVehicleDisplay,
  parts: ReadonlyArray<"label" | "type" | "plate"> = ["label", "plate"],
): string => {
  if (v.state !== "assigned") return v.label;
  const pick = (keys: ReadonlyArray<"label" | "type" | "plate">) =>
    [...new Set(keys.map((k) => vehicleText(v[k])).filter(Boolean))].join(" · ");
  // An "assigned" vehicle always has a make, model or plate.
  return pick(parts) || pick(["label", "plate"]) || NO_VEHICLE.label;
};

/**
 * Patch for putting a driver on a trip (or taking them off), the same from the
 * Bookings table and the trip panel: a driver = status "assigned"; no driver =
 * unassign (the server sets an assigned trip back to confirmed). A trip already
 * under way (en route, picked up, …) keeps its status.
 */
export const driverAssignPatch = (
  driverId: string | null | undefined,
  currentStatus?: string | null,
): { driverId: string; status?: "assigned" } => {
  const id = String(driverId ?? "").trim();
  if (!id) return { driverId: "" };
  const s = String(currentStatus ?? "").toLowerCase();
  if (s && !["pending", "pending_review", "confirmed", "assigned"].includes(s)) return { driverId: id };
  return { driverId: id, status: "assigned" };
};

/**
 * Driver the trip panel shows: the pick while editing, otherwise the trip's
 * saved driver — a pick waiting for confirmation, cancelled or refused by the
 * server never shows (QA 2026-12-22 bug 4).
 */
export const panelDriverId = (
  isEditing: boolean,
  pickedDriverId: string | null | undefined,
  savedDriverId: string | null | undefined,
): string => String((isEditing ? pickedDriverId : savedDriverId) ?? "");

/** Patch for a cancel / no-show confirmed in CancelTripModal (reason = shown label). */
export const cancelDialogPatch = (reason: string, note?: string): Record<string, string> => ({
  status: /no.?show/i.test(reason) ? "no_show" : "cancelled",
  cancelReason: reason,
  ...(note?.trim() ? { note: note.trim() } : {}),
});

/**
 * What the map panel says the trip's vehicle is doing. Uses the server's
 * statuses ("in-progress", "trip-started", …) — before it only knew dashboard
 * words, so every trip with a driver read "Staged at pickup" (QA 2026-12-22 C).
 */
export const tripVehicleStatusLabel = (
  trip: { status?: string; rawStatus?: string; driverArrivedAt?: string } | null | undefined,
  hasDriver: boolean,
): string => {
  if (!trip) return "";
  const s = String(trip.rawStatus || trip.status || "").toLowerCase();
  if (s === "completed") return "Trip completed";
  if (s === "trip-completed" || s === "dropped_off") return "Dropped off";
  if (s === "cancelled") return "Cancelled";
  if (s === "no-show" || s === "no_show") return "No-show";
  if (s === "trip-started" || s === "in_trip" || s === "picked_up") return "En route to drop-off";
  if (s === "in-progress" || s === "en_route") return "En route to pickup";
  if (!hasDriver) return "Awaiting assignment";
  if (s === "arrived" || (s === "confirmed" && trip.driverArrivedAt)) return "Arrived at pickup";
  return "Driver assigned";
};

/** Empty string = no `unassign` query param until the user picks a filter. */
export type DriverAssignmentFilter = "" | "all" | "assigned" | "unassigned";

/** Maps UI filter to `unassign` query param for approved/schedule/history lists. */
export const assignFilterToUnassignQuery = (
  filter: DriverAssignmentFilter,
): boolean | undefined => {
  if (filter === "unassigned") return true;
  if (filter === "assigned") return false;
  return undefined;
};

export const WEEKDAY_KEY_TO_NAME: Record<string, string> = {
  "0": "sunday",
  "1": "monday",
  "2": "tuesday",
  "3": "wednesday",
  "4": "thursday",
  "5": "friday",
  "6": "saturday",
};

export const to24hTime = (val?: string): string => {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)?$/i);
  if (!m) return "";
  let h = parseInt(m[1], 10);
  const ap = m[3]?.toUpperCase();
  if (ap === "PM" && h !== 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

/** Convert a time input (`09:15` or `09:15 AM`) into the API's `09:15 AM` format. */
export const toApiTime = (val?: string): string => {
  if (!val) return "";
  const s = String(val).trim();
  const already12h = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?\s*(AM|PM)$/i);
  if (already12h) {
    const h = String(parseInt(already12h[1], 10)).padStart(2, "0");
    return `${h}:${already12h[2]} ${already12h[3].toUpperCase()}`;
  }
  const m = s.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return s;
  let h = parseInt(m[1], 10);
  const ap = h >= 12 ? "PM" : "AM";
  const h12 = h % 12 || 12;
  return `${String(h12).padStart(2, "0")}:${m[2]} ${ap}`;
};

export const toYmd = (date: Date): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

/** Minutes from midnight for HTML `<input type="time">` value (`HH:mm`). */
export const parseTimeInputToMinutes = (value?: string): number | null => {
  if (!value?.trim()) return null;
  const m = String(value)
    .trim()
    .match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const h = parseInt(m[1], 10);
  const min = parseInt(m[2], 10);
  if (!Number.isFinite(h) || !Number.isFinite(min) || h < 0 || h > 23 || min < 0 || min > 59)
    return null;
  return h * 60 + min;
};

/** 810 → "1:30 PM". */
const to12h = (minutes: number) => {
  const h = Math.floor(minutes / 60) % 24;
  const m = minutes % 60;
  return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
};

/** Soft cap — warn if pickup is unusually early. */
export const MAX_PICKUP_BEFORE_APPOINTMENT_MIN = 240;
export const MIN_RETURN_AFTER_APPOINTMENT_MIN = 30;

export interface ScheduleTimeValidation {
  errors: string[];
  warnings: string[];
  pickupLeadMinutes: number | null;
}

export function validateServiceScheduleTimes(input: {
  requestedPickup?: string;
  appointmentTime?: string;
  returnPickup?: string;
  tripType?: string;
  isWillCall?: boolean;
  /** Suggested pickup ("HH:mm") from driving time + arrival buffer, if known. */
  suggestedPickup?: string;
  /** Return pickup is this many days after the trip date (0 = same day). */
  returnDayOffset?: number;
  /** Funding Source's least minutes between appointment and return (default 30). */
  minReturnGapMinutes?: number;
}): ScheduleTimeValidation {
  const errors: string[] = [];
  const warnings: string[] = [];

  const pickupMin = parseTimeInputToMinutes(input.requestedPickup);
  const apptMin = parseTimeInputToMinutes(input.appointmentTime);

  if (input.requestedPickup && pickupMin == null) {
    errors.push("Pickup time is not valid.");
  }
  if (input.appointmentTime && apptMin == null) {
    errors.push("Appointment time is not valid.");
  }

  let pickupLeadMinutes: number | null = null;

  if (pickupMin != null && apptMin != null) {
    pickupLeadMinutes = apptMin - pickupMin;
    // The gap is no longer a fixed 30 min: it is driving time + the funding
    // source's arrival buffer (suggested pickup). Only "before" is a hard rule.
    const suggestedMin = parseTimeInputToMinutes(input.suggestedPickup);
    if (pickupLeadMinutes <= 0) {
      errors.push("Pickup time cannot be at or after appointment time.");
    } else if (suggestedMin != null && pickupMin > suggestedMin) {
      warnings.push(
        `Pickup is later than the suggested ${to12h(suggestedMin)} — the passenger may arrive late.`,
      );
    } else if (pickupLeadMinutes > MAX_PICKUP_BEFORE_APPOINTMENT_MIN) {
      warnings.push(
        `Pickup is ${Math.round(pickupLeadMinutes / 60)} hours before appointment — confirm this is intentional.`,
      );
    }
  }

  const isRound = input.tripType === "round-trip";
  if (isRound && !input.isWillCall) {
    const returnMin = parseTimeInputToMinutes(input.returnPickup);
    if (!input.returnPickup?.trim()) {
      errors.push("Return pickup time is required for round trips, or turn on Will Call.");
    } else if (returnMin == null) {
      errors.push("Return time is not valid.");
    } else if (apptMin != null) {
      // Full date + time: 10 PM appointment, 8 AM return next day is fine.
      const days = Math.max(0, Math.round(input.returnDayOffset ?? 0));
      const afterAppt = days * 1440 + returnMin - apptMin;
      const gap = Math.max(0, input.minReturnGapMinutes ?? MIN_RETURN_AFTER_APPOINTMENT_MIN);
      if (afterAppt < gap) {
        errors.push(
          days === 0 && returnMin <= apptMin
            ? "Return pickup must be after the appointment time. For a next-day return, set the return date."
            : `Return pickup must be at least ${gap} minutes after the appointment time.`,
        );
      }
    }
  }

  return { errors, warnings, pickupLeadMinutes };
}

export const toLocationValue = (value: any): [number, number] | null => {
  if (value == null || value === "") return null;
  const loc = to2NumArrayLoc(value);
  return loc || null;
};

/**
 * Picker and geocode points are [latitude, longitude].
 * MongoDB GeoJSON expects [longitude, latitude].
 * A first value outside ±90 is already longitude, so it is left as-is.
 */
export const toGeoJsonPosition = (pair: [number, number]): [number, number] => {
  const [a, b] = pair;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return pair;
  if (Math.abs(a) > 90 && Math.abs(b) <= 90) return [a, b];
  return [b, a];
};

export { imageUrl, resolveMediaUrl } from "@/utils/imageUrl";

export const isMongoId = (value?: string): boolean =>
  /^[a-fA-F0-9]{24}$/.test(String(value || "").trim());

export const apiErrorMessage = (err: any, fallback = "Request failed"): string => {
  const messages = err?.data?.errorMessages;
  if (Array.isArray(messages) && messages.length) {
    return messages
      .map((m: any) => m?.message)
      .filter(Boolean)
      .join(". ");
  }
  return err?.data?.message || err?.error || fallback;
};

export const weekdayKeysToNames = (keys: string[]): string[] =>
  keys.map((k) => WEEKDAY_KEY_TO_NAME[k] || String(k).toLowerCase()).filter(Boolean);

export const isRoundTrip = (type?: string): boolean => {
  const t = String(type || "").toLowerCase();
  return t === "round-trip" || t === "round_trip";
};

export const combineServiceDateTime = (serviceDate?: string, time?: string): string | undefined => {
  if (!serviceDate) return undefined;
  const ymd = String(serviceDate)
    .trim()
    .match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (!ymd) return serviceDate;
  const t24 = to24hTime(time) || "00:00";
  const [hh, mm] = t24.split(":").map(Number);
  return new Date(
    Number(ymd[1]),
    Number(ymd[2]) - 1,
    Number(ymd[3]),
    hh || 0,
    mm || 0,
  ).toISOString();
};

const personName = (
  person?: Pick<IBookingUser, "firstName" | "middleName" | "lastName"> | null,
): string => {
  if (!person) return "";
  return [person.firstName, person.middleName, person.lastName]
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
};

import { extractGpsFromAddress } from "@/utils/geofenceEngine";
import { normalizeAddressText } from "@/utils/addressText";

/** Whole years from a date of birth (UTC date parts), or null. */
const ageFromDob = (iso?: string | null): number | null => {
  if (!iso) return null;
  const dob = new Date(iso);
  if (Number.isNaN(dob.getTime())) return null;
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const m = today.getUTCMonth() - dob.getUTCMonth();
  if (m < 0 || (m === 0 && today.getUTCDate() < dob.getUTCDate())) age--;
  return age >= 0 ? age : null;
};
import { parseRouteCoordinate } from "@/utils/googleMaps";

const personInitials = (person?: Pick<IBookingUser, "firstName" | "lastName"> | null): string => {
  if (!person) return "";
  return `${person.firstName?.[0] || ""}${person.lastName?.[0] || ""}`.toUpperCase();
};

const inCoordRange = (a: number, b: number) =>
  Number.isFinite(a) && Number.isFinite(b) && Math.abs(a) <= 180 && Math.abs(b) <= 180 &&
  (Math.abs(a) <= 90 || Math.abs(b) <= 90);

/**
 * A coordinate pair from an array or a "lat, lng" string. Address text is NOT
 * a coordinate: before, the first two numbers of "7201 Stafford Park Dr, VA
 * 23234" became [7201, 23234], and text with no numbers fell back to a fixed
 * Richmond point, so rules / prices / routes ran on a wrong place (Google:
 * "Longitude must be in the range [-180, 180]"). Address text returns
 * undefined, and callers geocode it.
 */
export const to2NumArrayLoc = (val: any): [number, number] | undefined => {
  if (val == null || val === "") return undefined;

  if (Array.isArray(val)) {
    if (val.length >= 2) {
      const n1 = Number(val[0]);
      const n2 = Number(val[1]);
      if (inCoordRange(n1, n2)) return [n1, n2];
    }
    return undefined;
  }

  const strVal = String(val).trim();
  if (!strVal) return undefined;

  // Only a bare pair: "37.40, -77.73" / "[-77.73, 37.40]".
  const pair = /^\[?\s*(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*\]?$/.exec(strVal);
  if (pair) {
    const n1 = Number(pair[1]);
    const n2 = Number(pair[2]);
    if (inCoordRange(n1, n2)) return [n1, n2];
  }

  return extractGpsFromAddress(strVal);
};

/**
 * A point for the map from a stored booking value or user text.
 *
 * Stored points (arrays and GeoJSON objects) are [longitude, latitude], the
 * order the backend, the app and the booking form save. Before, an array was
 * read as [latitude, longitude] unless its first value was beyond ±90, which
 * never happens in Virginia (lng ≈ -77): a Richmond trip [-77.59, 37.39] became
 * lat -77.59 (Antarctica), so Trip History centred there, routes were near zero
 * and reverse geocoding returned plus codes.
 *
 * Text ("37.39, -77.59", what a person types) stays latitude first.
 */
export const parseLatLng = (val: any): { lat: number; lng: number } | null => {
  if (val == null || val === "") return null;
  if (typeof val === "object") return parseRouteCoordinate(val);
  const loc = to2NumArrayLoc(val);
  if (!loc || !Number.isFinite(loc[0]) || !Number.isFinite(loc[1])) return null;
  let [n1, n2] = loc;
  if (Math.abs(n1) > 90 && Math.abs(n2) <= 90) {
    return { lat: n2, lng: n1 };
  }
  return { lat: n1, lng: n2 };
};

export const extractBookingStopsCoords = (b: any): { lat: number; lng: number }[] => {
  if (!b) return [];
  const rawStops = b.stopAddressRaw ?? b.stops ?? b.stopAddress ?? b.stop;
  if (!rawStops) return [];

  if (Array.isArray(rawStops)) {
    if (
      rawStops.length === 2 &&
      typeof rawStops[0] === "number" &&
      typeof rawStops[1] === "number"
    ) {
      const parsed = parseLatLng(rawStops);
      return parsed ? [parsed] : [];
    }
    const results: { lat: number; lng: number }[] = [];
    rawStops.forEach((item: any) => {
      const parsed = parseLatLng(item);
      if (parsed) results.push(parsed);
    });
    return results;
  }

  const parsed = parseLatLng(rawStops);
  return parsed ? [parsed] : [];
};

/**
 * Text for a stored place. A stored point is [longitude, latitude]; as text it
 * is written "latitude, longitude" (how people read and type coordinates, and
 * how parseLatLng / to2NumArrayLoc read text back). Before, the pair was
 * written as stored ("-77.59, 37.39"), so the popup showed "lng, lat" and an
 * edited trip could save the point reversed.
 */
export const formatLocationString = (val: any): string => {
  if (val == null || val === "") return "N/A";
  if (Array.isArray(val)) {
    const clean = val.filter((x) => x != null && x !== "");
    if (clean.length === 2 && !isNaN(Number(clean[0])) && !isNaN(Number(clean[1]))) {
      return `${clean[1]}, ${clean[0]}`;
    }
    return clean.join(", ");
  }
  return String(val);
};

const pricingNum = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/**
 * Booking trip reasons accepted by the API (`AppointmentType`).
 * A contract's trip-reason rule only applies when its name is one of these.
 */
export const TRIP_REASONS = [
  "Medical Appointment",
  "Dialysis",
  "Chemotherapy",
  "Physical Therapy",
  "Hospital Discharge",
  "Specialist Visit",
  "Routine Checkup",
  "Eye Exam",
  "Dental",
  "Personal",
] as const;

/** Money is always 2-dp — same rounding as the backend `toMoney`. */
export const toMoney = (value: unknown): number =>
  Math.round((pricingNum(value) + Number.EPSILON) * 100) / 100;

/**
 * `totalPrice = organizationContribution + passengerCoPay`.
 * The org share is the full funding-source charge; copay is never netted out of it.
 */
export const fareTotal = (organizationContribution: unknown, passengerCoPay: unknown): number =>
  toMoney(toMoney(organizationContribution) + toMoney(passengerCoPay));

export const normalizePricingLegs = (raw: unknown): IBookingPricingLeg[] => {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item) => item && typeof item === "object") as IBookingPricingLeg[];
};

export const formatPricingZone = (zone?: string | null): string => {
  const z = String(zone || "")
    .trim()
    .toLowerCase();
  if (!z) return "";
  if (z === "inside") return "Inside";
  if (z === "outside") return "Outside";
  return z.charAt(0).toUpperCase() + z.slice(1);
};

/** Primary zone label for table County column (from API pricingLegs). */
export const pricingZonesDisplay = (legs: IBookingPricingLeg[]): string => {
  if (!legs.length) return "";
  if (legs.length === 1) return formatPricingZone(legs[0].zone);
  return legs
    .map((leg) => {
      const legLabel =
        String(leg.leg || "").toLowerCase() === "return"
          ? "Return"
          : String(leg.leg || "").toLowerCase() === "outbound"
            ? "Out"
            : "Leg";
      return `${legLabel}: ${formatPricingZone(leg.zone) || "—"}`;
    })
    .join(" · ");
};

export const sumPricingLegs = (legs: IBookingPricingLeg[]) => ({
  passengerCoPay: legs.reduce((sum, leg) => sum + pricingNum(leg.passengerCoPay), 0),
  fundingSourceCharge: legs.reduce((sum, leg) => sum + pricingNum(leg.fundingSourceCharge), 0),
  billingMileage: legs.reduce((sum, leg) => sum + pricingNum(leg.billingMileage), 0),
});

export const zoneBadgeTone = (zone?: string | null): string => {
  const z = String(zone || "")
    .trim()
    .toLowerCase();
  if (z === "inside") return "text-accent bg-accent/10 border-accent/25";
  if (z === "outside") return "text-urgent bg-urgent/10 border-urgent/25";
  return "text-ink-3 bg-bg border-line-2";
};

export const payerSourceObjectLabel = (payer: unknown): string => {
  if (!payer || typeof payer !== "object") return "";
  const p = payer as { name?: string; title?: string; payerName?: string };
  return String(p.name || p.title || p.payerName || "").trim();
};

export const parseStopsArray = (stopAddressVal: any): string[] => {
  if (stopAddressVal == null || stopAddressVal === "") return [];
  if (Array.isArray(stopAddressVal)) {
    const clean = stopAddressVal.filter((x) => x != null && x !== "");
    if (clean.length === 2 && !isNaN(Number(clean[0])) && !isNaN(Number(clean[1]))) {
      // Stored [lng, lat] -> "lat, lng" text (see formatLocationString).
      return [`${clean[1]}, ${clean[0]}`];
    }
    return clean.map((s) => (Array.isArray(s) ? formatLocationString(s) : String(s)));
  }
  return [String(stopAddressVal)];
};

/** Shown when a trip has no mobility on record (never assume Ambulatory). */
export const MOBILITY_UNKNOWN = "Unknown";

/** Mobility name for display: the booked one, or "Unknown" (QA 12/22 round 5 #3). */
export const mobilityLabel = (value: unknown): string => {
  const text = typeof value === "string" ? value.trim() : "";
  return text && !isMongoId(text) ? text : MOBILITY_UNKNOWN;
};

/** Booked miles of one trip: billed miles, else the measured route; undefined when unknown. */
const tripMiles = (b: IBooking, legMiles?: number): number | undefined => {
  const raw = b as unknown as Record<string, unknown>;
  const found = [legMiles, raw.billingMileage, raw.calculatedRouteMileage]
    .map(Number)
    .find((n) => Number.isFinite(n) && n > 0);
  return found === undefined ? undefined : Math.round(found * 100) / 100;
};

export const mapApiBooking = (b: IBooking) => {
  const userObj = typeof b.userId === "object" && b.userId ? (b.userId as IBookingUser) : null;
  const driverObj =
    typeof b.driverId === "object" && b.driverId ? (b.driverId as IBookingDriver) : null;
  const mobilityObj =
    typeof b.mobilityRequirements === "object" && b.mobilityRequirements
      ? (b.mobilityRequirements as IMobilityRequirement)
      : null;
  const rawMobilityId =
    mobilityObj?._id ||
    (typeof b.mobilityRequirements === "string" && isMongoId(b.mobilityRequirements)
      ? b.mobilityRequirements
      : undefined);
  const payerObj = typeof b.payerSource === "object" && b.payerSource ? b.payerSource : null;
  // Payer comes from booking.payerSource (County.payersId is no longer populated).
  const payerSourceName = payerSourceObjectLabel(payerObj);
  const countyPayerName = payerSourceName;
  // The Funding Source shown is the trip's County (what was selected), not the
  // billing payer linked to it — that payer's name can differ (e.g. "(Demo)").
  const bookingCountyName =
    typeof b.countyId === "object" && b.countyId
      ? String(b.countyId.name || b.countyId.countyName || "").trim()
      : "";
  const fundingSourceLabel = bookingCountyName || payerSourceName || b.programContext || "";

  // QA 2026-12-19 p.6: "First Last" on every screen.
  const riderName = formatRiderName(userObj, "Rider");
  const driverName = personName(driverObj) || undefined;
  const pickupTime = b.pickupTime || "";
  const appointmentTime = b.appointmentTime || "";
  const returnTime = b.returnTime || "";

  let mappedStatus = String(b.bookingStatus || "pending").toLowerCase();
  if (mappedStatus === "pending") mappedStatus = "pending_review";
  // Not approved yet: it is in the Pending Review queue, so show it as such
  // (same rule as the server's pendingReviewFilter).
  else if (b.isApproved === "pending" && ["confirmed", "assigned"].includes(mappedStatus))
    mappedStatus = "pending_review";

  const tripType = b.tripType || "one-way";
  const pricingLegs = normalizePricingLegs((b as IBooking).pricingLegs);
  const legTotals = sumPricingLegs(pricingLegs);
  const primaryZone = pricingLegs[0]?.zone;
  const pricingZoneLabel = pricingZonesDisplay(pricingLegs);
  // `price` is only a legacy alias of the copay, so it may back-fill the copay
  // but never the funding-source charge.
  const passengerCopay = toMoney(
    b.passengerCoPay != null
      ? b.passengerCoPay
      : pricingLegs.length
        ? legTotals.passengerCoPay
        : b.price,
  );
  const fundingSourceCharge = toMoney(
    b.organizationContribution != null ? b.organizationContribution : legTotals.fundingSourceCharge,
  );
  const totalPrice = fareTotal(fundingSourceCharge, passengerCopay);
  const billingMileage = legTotals.billingMileage > 0 ? legTotals.billingMileage : undefined;

  return {
    id: b._id,
    _id: b._id,
    /** Server trip number ("LOGISS-30D8E3"); show with `tripRef()`. */
    tripNumber: typeof b.tripNumber === "string" && b.tripNumber.trim() ? b.tripNumber.trim() : undefined,
    /** undefined = older server (field not sent); null = no vehicle yet. */
    vehicle: b.vehicle === undefined ? undefined : mapBookingVehicle(b.vehicle),
    pickupTimeSource: b.pickupTimeSource,
    assignSeq: b.assignSeq,
    passengerId: userObj?.id || userObj?._id || (typeof b.userId === "string" ? b.userId : ""),
    rider: {
      name: riderName,
      initials: personInitials(userObj) || "R",
      profile: userObj?.profile,
      // QA 2026-12-19: the user record keeps the phone in `contact`.
      phone: (userObj as any)?.phone || (userObj as any)?.contact || undefined,
      email: (userObj as any)?.email,
      dateOfBirth: (userObj as any)?.dateOfBirth,
      age: ageFromDob((userObj as any)?.dateOfBirth) ?? undefined,
    },
    pickup: formatLocationString(b.pickupLocation),
    /** Street address as booked (shown instead of coordinates). */
    pickupAddressText: normalizeAddressText((b as any).pickupAddress) || undefined,
    dropoffAddressText: normalizeAddressText((b as any).dropOffAddress) || undefined,
    stopAddressText: normalizeAddressText((b as any).stopAddressText) || undefined,
    pickupLocationRaw: b.pickupLocation,
    dropoff: formatLocationString(b.dropOffLocation),
    dropOffLocationRaw: b.dropOffLocation,
    stops: parseStopsArray(b.stopAddress),
    stopAddressRaw: b.stopAddress,
    // A bare id (list sent without populate) or nothing is "Unknown", never
    // a guessed "Ambulatory" (QA 12/22 round 5 #3).
    mobility: mobilityLabel(
      mobilityObj?.name ||
        (typeof b.mobilityRequirements === "string" ? b.mobilityRequirements : ""),
    ),
    mobilityId: rawMobilityId,
    mobilityRequirementsId: rawMobilityId,
    mobilityPrice: mobilityObj?.price || 0,
    status: mappedStatus,
    rawStatus: b.bookingStatus,
    /** "pending" = still waiting for approval (a cancel there is a decline). */
    isApproved: b.isApproved,
    cancellationReason: b.cancellationReason || "",
    /** Shown as "Cancellation Reason" in the trip details popup. */
    cancelReason: b.cancellationReason || "",
    noShowReason: b.noShowReason || "",
    /** Super admin only — backend sends it to no other role. */
    adminStatus: b.adminStatus,
    scheduledTime:
      combineServiceDateTime(b.serviceDate, pickupTime) || b.createdAt || new Date().toISOString(),
    serviceDate: b.serviceDate,
    pickupTime,
    requestedPickup: pickupTime,
    appointmentTime,
    driverArrivedAt: b.driverArrivedAt || "",
    driverPicupAt: b.driverPicupAt || "",
    driverDropOffAt: b.driverDropOffAt || "",
    returnTime,
    returnPickup: returnTime,
    driverId:
      driverObj?._id || driverObj?.id || (typeof b.driverId === "string" ? b.driverId : undefined),
    driverName,
    // QA 12/22 round 6 #1: the trip's own driver, for when the drivers list
    // is not loaded (trip opened from a notification).
    driverPhone: String((driverObj as any)?.contact || (driverObj as any)?.phone || "").trim() || undefined,
    driverRating:
      Number((driverObj as any)?.driverRating) > 0 ? Number((driverObj as any).driverRating) : undefined,
    driverProfile: driverObj?.profile,
    tripType,
    type: tripType,
    // Round trip = two linked trips (QA-09/10): which leg this is.
    reservationId: (b as any).reservationId,
    legRole: (b as any).legRole as "outbound" | "return" | undefined,
    legIndex: (b as any).legRole === "return" ? 2 : (b as any).legRole === "outbound" ? 1 : undefined,
    legLabel: (b as any).legRole === "return" ? "Return" : (b as any).legRole === "outbound" ? "Outbound" : undefined,
    linkedLegId: (b as any).linkedLegId ? String((b as any).linkedLegId) : undefined,
    returnDate: (b as any).returnDate,
    willCall: Boolean((b as any).willCall),
    willCallStatus: (b as any).willCallStatus as "awaiting" | "requested" | "activated" | undefined,
    /** Will Call not yet scheduled by dispatch (no pickup time, no driver). */
    awaitingWillCall:
      Boolean((b as any).willCall) && (b as any).willCallStatus !== "activated",
    tripReason: b.tripReason,
    reason: b.tripReason,
    passengerSeats: b.passengerSeats || 1,
    programContext: b.programContext,
    countyPayerName,
    fundingSource: fundingSourceLabel,
    paymentMethod: fundingSourceLabel,
    fundingSourceId:
      payerObj?._id || (typeof b.payerSource === "string" ? b.payerSource : undefined),
    countyId:
      typeof b.countyId === "object" && b.countyId?._id
        ? b.countyId._id
        : typeof b.countyId === "string"
          ? b.countyId
          : undefined,
    isRecurring: Boolean(b.recurringBooking),
    recurringDays: b.selectedDate || [],
    endDate: b.endDate,
    tripNote: b.tripNote,
    notes: b.tripNote,
    internalPrivateNote: b.internalPrivateNote,
    privateNotes: b.internalPrivateNote,
    // Three fare amounts — never merged:
    //   passengerCopay       rider pays
    //   fundingSourceCharge  funding source / county pays (organizationContribution)
    //   totalPrice           fundingSourceCharge + passengerCopay
    price: passengerCopay,
    cost: fundingSourceCharge,
    copay: passengerCopay,
    passengerCopay,
    fundingSourceCharge,
    totalPrice,
    organizationContribution: fundingSourceCharge,
    passengerCoPay: passengerCopay,
    // QA 2026-12-19: quote as booked, kept when a cancel / no-show changed the fare.
    originalQuote:
      (b as any).originalQuote && typeof (b as any).originalQuote === "object"
        ? {
            totalPrice: toMoney((b as any).originalQuote.totalPrice),
            passengerCopay: toMoney((b as any).originalQuote.passengerCoPay),
            fundingSourceCharge: toMoney((b as any).originalQuote.organizationContribution),
          }
        : undefined,
    pricingLegs,
    pricingZoneLabel,
    primaryPricingZone: primaryZone,
    billingMileage,
    // QA 23 Dec 2026: never mapped, so run sheets showed 0.0 mi and every trip
    // was 45 minutes long.
    miles: tripMiles(b, billingMileage),
    billingMileageSource: b.billingMileageSource,
    /** Driven miles from the driver's GPS; the note says why there are none. */
    gpsMiles: typeof b.actualGpsMileage === "number" ? b.actualGpsMileage : undefined,
    gpsMilesNote: b.gpsMileageNote || undefined,
    copayHold: b.copayHold ?? undefined,
    insideCounty: primaryZone === "inside" ? true : primaryZone === "outside" ? false : undefined,
    recurringBatchId: b.recurringBatchId,
    // Submission time and origin come from the server (QA-07).
    submittedTime: (b as any).createdAt,
    bookingChannel: (b as any).bookingChannel,
    paymentStatus: b.paymentStatus,
    // Client 23 Dec 2026: "Nothing Owed" for a $0 trip (stored "paid").
    paymentLabel: paymentLabelOf({
      paymentStatus: b.paymentStatus,
      paymentLabel: (b as any).paymentLabel,
      passengerCopay,
    }),
    // QA round 7 P2b: each entry reads as written, never from the trip's
    // current co-pay.
    auditTrail: mapAuditTrail((b as any).auditTrail),
    createdAt: b.createdAt,
    updatedAt: b.updatedAt,
  };
};

/** How each booking channel reads (server values, see booking.channel.ts). */
export const BOOKING_CHANNEL_LABELS: Record<string, string> = {
  customer_app: "Customer App",
  dispatcher_portal: "Dispatcher Portal",
  admin_dashboard: "Admin Dashboard",
  driver_app: "Driver App",
  facility_portal: "Facility Portal",
  website: "Website",
  external_api: "External API",
  system: "System",
};

const ROLE_LABELS: Record<string, string> = {
  USER: "Rider",
  DISPATCHER: "Dispatcher",
  SUPER_ADMIN: "Admin",
  DRIVER: "Driver",
};

/**
 * Client 23 Dec 2026: a $0 trip is stored "paid" but nothing was collected,
 * so staff see "Nothing Owed", never "Paid". The server sends `paymentLabel`;
 * older responses without it are derived the same way.
 */
export const isNothingOwed = (t: { paymentStatus?: unknown; passengerCopay?: unknown }) =>
  t?.paymentStatus === "paid" && (Number(t.passengerCopay ?? 0) || 0) <= 0;

export const paymentLabelOf = (t: {
  paymentStatus?: unknown;
  paymentLabel?: unknown;
  passengerCopay?: unknown;
}): string => {
  if (typeof t?.paymentLabel === "string" && t.paymentLabel.trim()) return t.paymentLabel.trim();
  if (isNothingOwed(t)) return "Nothing Owed";
  const s = typeof t?.paymentStatus === "string" ? t.paymentStatus.trim() : "";
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
};

/**
 * Trail entries written before the server said "nothing owed" (22 Dec 2026)
 * may read "Payment: pending → paid" on a $0 trip.
 * QA 23 Dec 2026 round 7 (P2b): an entry must keep its meaning, so it is
 * never re-read from the trip's CURRENT co-pay (86819E: the cancel line went
 * "nothing owed" -> "paid" once the fare changed). A "paid" side becomes
 * "nothing owed" only when the same entry records that side's co-pay as $0;
 * otherwise the entry is shown as stored. Newer entries already store
 * "nothing owed" (server, at write time).
 */
const nothingOwedFromEntry = (e: any) => {
  if (!Array.isArray(e?.changes)) return e;
  const copay = e.changes.find((c: any) => c?.field === "passengerCoPay");
  if (!copay) return e;
  const zero = (v: unknown) =>
    v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) <= 0;
  const side = (value: unknown, copayAt: unknown) =>
    value === "paid" && zero(copayAt) ? "nothing owed" : value;
  const changes = e.changes.map((c: any) =>
    c?.field === "paymentStatus"
      ? { ...c, from: side(c.from, copay.from), to: side(c.to, copay.to) }
      : c,
  );
  const m = typeof e?.summary === "string" ? /^Payment: (.+?) → (.+)$/.exec(e.summary) : null;
  const summary = m ? `Payment: ${side(m[1], copay.from)} → ${side(m[2], copay.to)}` : e?.summary;
  return { ...e, summary, changes };
};

/** Server trail -> rows the trip popup shows ("Ann Lee (Rider) · Customer App"). */
export const mapAuditTrail = (input: unknown) => {
  if (!Array.isArray(input)) return undefined;
  const raw = input.map(nothingOwedFromEntry);
  return raw.map((e: any, i: number) => {
    const who = [e?.name, e?.role ? `(${ROLE_LABELS[e.role] ?? e.role})` : ""]
      .filter(Boolean)
      .join(" ");
    const channel = BOOKING_CHANNEL_LABELS[e?.channel] ?? "";
    return {
      id: `srv-${i}-${e?.at ?? ""}`,
      at: e?.at,
      action: e?.action,
      summary: e?.summary,
      reason: e?.reason,
      by: [who, channel].filter(Boolean).join(" · ") || undefined,
      changes: Array.isArray(e?.changes) ? e.changes : undefined,
    };
  });
};

const AUDIT_FIELD_LABELS: Record<string, string> = {
  serviceDate: "Date",
  pickupTime: "Pickup time",
  appointmentTime: "Appointment",
  returnTime: "Return time",
  pickupAddress: "Pickup",
  dropOffAddress: "Drop-off",
  stopAddressText: "Stop",
  pickupLocation: "Pickup point",
  dropOffLocation: "Drop-off point",
  tripReason: "Trip reason",
  tripType: "Trip type",
  passengerSeats: "Passengers",
  mobilityRequirements: "Mobility",
  countyId: "Funding Source",
  payerSource: "Payer",
  driverId: "Driver",
  bookingStatus: "Status",
  isApproved: "Approval",
  paymentStatus: "Payment",
  tripNote: "Trip note",
  internalPrivateNote: "Private note",
  noShowReason: "No-show reason",
  cancellationReason: "Cancellation reason",
  // QA round 7 P2a: a correction's fare changes.
  passengerCoPay: "Copay",
  organizationContribution: "Payer charge",
  totalPrice: "Total",
};

const auditValue = (v: unknown): string => {
  if (v === null || v === undefined || v === "") return "—";
  if (Array.isArray(v)) return v.map((x) => auditValue(x)).join(", ");
  if (typeof v === "object") return "…";
  const text = String(v);
  if (/^[0-9a-f]{24}$/i.test(text)) return `…${text.slice(-6)}`;
  return text.length > 60 ? `${text.slice(0, 57)}…` : text;
};

const MONEY_AUDIT_FIELDS = new Set(["passengerCoPay", "organizationContribution", "totalPrice"]);

/** "$10.00" for a money field; anything else as auditValue. */
const auditFieldValue = (field: string, v: unknown): string => {
  if (TRIP_STAMP_FIELDS.has(field) && v) return formatInstantWithZone(v) || auditValue(v);
  return MONEY_AUDIT_FIELDS.has(field) && v != null && v !== "" && Number.isFinite(Number(v))
    ? `$${Number(v).toFixed(2)}`
    : auditValue(v);
};

/** "Pickup time: 09:00 AM → 08:45 AM" lines for one audit entry. */
export const auditChangeLines = (changes: unknown): string[] =>
  Array.isArray(changes)
    ? changes
        .filter((c: any) => c && typeof c.field === "string")
        // QA 12/22 F: older entries stored "nothing → nothing"; a line whose two
        // sides read the same says nothing, so it is not shown.
        .filter((c: any) => auditFieldValue(c.field, c.from) !== auditFieldValue(c.field, c.to))
        .map(
          (c: any) =>
            `${AUDIT_FIELD_LABELS[c.field] ?? c.field}: ${auditFieldValue(c.field, c.from)} → ${auditFieldValue(c.field, c.to)}`,
        )
    : [];

export const extractBookingPeople = (bookings: IBooking[]) => {
  const users = new Map<string, IBookingUser>();
  const drivers = new Map<string, IBookingDriver>();
  const mobility = new Map<string, IMobilityRequirement>();

  bookings.forEach((b) => {
    if (typeof b.userId === "object" && b.userId?._id) users.set(b.userId._id, b.userId);
    if (typeof b.driverId === "object" && b.driverId?._id) drivers.set(b.driverId._id, b.driverId);
    if (typeof b.mobilityRequirements === "object" && b.mobilityRequirements?._id) {
      mobility.set(b.mobilityRequirements._id, b.mobilityRequirements);
    }
  });

  return {
    users: Array.from(users.values()),
    drivers: Array.from(drivers.values()),
    mobility: Array.from(mobility.values()),
  };
};

// Helper: check if two time windows overlap (within 1.5 hours either side)
export const hasTimeConflict = (existingTrip: any, candidateTime: string | null) => {
  if (!existingTrip.scheduledTime || !candidateTime) return false;
  const existing = new Date(existingTrip.scheduledTime).getTime();
  const candidate = new Date(candidateTime).getTime();
  if (Number.isNaN(existing) || Number.isNaN(candidate)) return false;
  const BUFFER_MS = 90 * 60 * 1000; // 1.5 hour buffer
  return Math.abs(existing - candidate) < BUFFER_MS;
};

// Helper: check if driver vehicle type matches trip mobility need
export const isVehicleMatch = (driver: any, booking: any) => {
  // Same rule as the server (booking.vehicleFit.ts). "Power Wheelchair" used to
  // look for the word "power" in the vehicle type and never matched.
  const words = (v: unknown) => String(v ?? "").replace(/[_-]+/g, " ");
  const need = words(booking?.mobility);
  const type = words(driver?.vehicle?.type);
  if (/stretcher|gurney/i.test(need)) return /stretcher|gurney/i.test(type);
  if (/wheel\s?chair/i.test(need)) {
    // What Fleet records decides; the type text only when nothing is recorded.
    const v = driver?.vehicle;
    if (v?.wheelchairCapacity === 0 || v?.rampOrLift === "none" || v?.hasSecurement === false) {
      return false;
    }
    return Number(v?.wheelchairCapacity) > 0 || /wheel\s?chair|\bwav\b/i.test(type);
  }
  return true; // ambulatory / walker / cane can use any van
};

/** Convert front-end edit patch objects to the exact backend IBooking schema payload structure. */
/**
 * Dashboard status words -> the server's bookingStatus values. The server
 * knows only: pending, assigned, in-progress (en route), confirmed (arrived),
 * trip-started (picked up), trip-completed (dropped off), completed,
 * cancelled, no-show. Sending anything else failed with an enum error.
 */
const DASHBOARD_TO_API_STATUS: Record<string, string> = {
  pending_review: "pending",
  pending: "pending",
  dispatched: "assigned",
  en_route: "in-progress",
  arrived: "confirmed",
  in_trip: "trip-started",
  picked_up: "trip-started",
  dropped_off: "trip-completed",
  no_show: "no-show",
};

const STATUS_LABELS: Record<string, string> = {
  pending_review: "Pending Review",
  pending: "Pending Review",
  confirmed: "Confirmed",
  assigned: "Assigned",
  "in-progress": "En Route",
  "trip-started": "Picked Up",
  "trip-completed": "Dropped Off",
  completed: "Completed",
  cancelled: "Cancelled",
  "no-show": "No Show",
  no_show: "No Show",
  // Dashboard words (status dropdowns) and approval values.
  dispatched: "Assigned",
  en_route: "En Route",
  in_progress: "En Route",
  arrived: "Arrived",
  in_trip: "Picked Up",
  picked_up: "Picked Up",
  dropped_off: "Dropped Off",
  approved: "Approved",
  rejected: "Declined",
};

/** Human label for a trip status value ("in-progress" -> "En Route"). */
export const statusLabel = (status: string): string =>
  STATUS_LABELS[String(status).toLowerCase()] ?? status;

/**
 * A trip still waiting for approval (Pending Review). Closing one is a
 * decline ("rejected"); closing any other trip is a cancel.
 */
export const isAwaitingApproval = (trip?: Record<string, any> | null): boolean => {
  if (!trip) return false;
  if (trip.isApproved === "pending") return true;
  if (trip.isApproved === "rejected") return false;
  // Same rule as the server (awaitingApproval): a trip set back to Pending
  // Review may still carry isApproved "approved".
  const raw = String(trip.rawStatus ?? trip.bookingStatus ?? "").toLowerCase();
  if (raw) return raw === "pending";
  return trip.status === "pending_review" || trip.status === "pending";
};

/**
 * Body for the Cancel Booking dialog. A cancel sends only the status and the
 * reason, so the approval stays as it was (never "rejected"); a decline of a
 * trip still waiting for approval also sets isApproved "rejected".
 */
export const cancelOrDeclinePayload = (
  trip: Record<string, any> | null | undefined,
  reason?: string,
  note?: string,
): Record<string, any> => {
  const cleanReason = typeof reason === "string" ? reason.trim().slice(0, 500) : "";
  const cleanNote = typeof note === "string" ? note.trim().slice(0, CANCEL_NOTE_MAX) : "";
  return {
    ...(isAwaitingApproval(trip) ? { isApproved: "rejected" } : {}),
    bookingStatus: "cancelled",
    ...(cleanReason ? { cancellationReason: cleanReason } : {}),
    ...(cleanNote ? { note: cleanNote } : {}),
  };
};

/** Optional staff note on a cancel / no-show (server max). */
export const CANCEL_NOTE_MAX = 500;

/** QA 2026-12-22 (B): the cancel dialog's title names the trip being cancelled. */
export const cancelDialogTitle = (count: number, tripLabel?: string): string =>
  count > 1 ? `Cancel ${count} Bookings` : tripLabel ? `Cancel Booking ${tripLabel}` : "Cancel Booking";

export const mapPatchToApiPayload = (patch: Record<string, any>): Record<string, any> => {
  const payload: Record<string, any> = {};

  // 1. Service Date (serviceDate) -> "2026-10-16"
  const dateVal = patch.serviceDate || patch.scheduledDate || patch.scheduledTime;
  if (dateVal) {
    payload.serviceDate = String(dateVal).slice(0, 10);
  }

  // 2. Pickup Time (pickupTime) -> "09:22 AM"
  const pickupTimeVal = patch.pickupTime || patch.requestedPickup || patch.scheduledTimeOfDay;
  if (pickupTimeVal) {
    payload.pickupTime = toApiTime(pickupTimeVal);
  }

  // 3. Appointment Time (appointmentTime) -> "08:00 AM"
  if (patch.appointmentTime) {
    payload.appointmentTime = toApiTime(patch.appointmentTime);
  }

  // 4. Return Time (returnTime) -> "12:30 PM"
  const returnTimeVal = patch.returnTime || patch.returnPickup;
  if (returnTimeVal) {
    payload.returnTime = toApiTime(returnTimeVal);
  }

  // 5. Pickup Location (pickupLocation) -> GeoJSON [longitude, latitude]
  const pickupLocVal = patch.pickupLocation !== undefined ? patch.pickupLocation : patch.pickup;
  if (pickupLocVal !== undefined && pickupLocVal !== null && pickupLocVal !== "") {
    const locArr = to2NumArrayLoc(pickupLocVal);
    if (locArr) payload.pickupLocation = toGeoJsonPosition(locArr);
  }

  // 6. Dropoff Location (dropOffLocation) -> GeoJSON [longitude, latitude]
  const dropoffLocVal = patch.dropOffLocation !== undefined ? patch.dropOffLocation : patch.dropoff;
  if (dropoffLocVal !== undefined && dropoffLocVal !== null && dropoffLocVal !== "") {
    const locArr = to2NumArrayLoc(dropoffLocVal);
    if (locArr) payload.dropOffLocation = toGeoJsonPosition(locArr);
  }

  // 7. Stop Address (stopAddress) -> GeoJSON [longitude, latitude]
  const stopAddressVal =
    patch.stopAddress !== undefined
      ? patch.stopAddress
      : Array.isArray(patch.stops)
        ? patch.stops[0]
        : patch.stop;
  if (stopAddressVal !== undefined && stopAddressVal !== null && stopAddressVal !== "") {
    const locArr = to2NumArrayLoc(stopAddressVal);
    if (locArr) payload.stopAddress = toGeoJsonPosition(locArr);
  }

  // Address text of a changed place (shown on the trip instead of coordinates).
  for (const key of ["pickupAddress", "dropOffAddress", "stopAddressText"] as const) {
    const text = typeof patch[key] === "string" ? patch[key].trim() : "";
    if (text) payload[key] = text;
  }

  // 8. Mobility Requirements (mobilityRequirements) -> Mongo ObjectId string
  let mobVal = patch.mobilityRequirements || patch.mobilityId || patch.mobility;
  if (typeof mobVal === "object" && mobVal != null) {
    mobVal = mobVal._id || mobVal.id;
  }
  if (mobVal && isMongoId(String(mobVal))) {
    payload.mobilityRequirements = String(mobVal);
  }

  // 9. Trip Note / Driver Instructions (tripNote)
  const tripNoteVal = patch.tripNote !== undefined ? patch.tripNote : patch.notes;
  if (tripNoteVal !== undefined) {
    payload.tripNote = String(tripNoteVal);
  }

  // 10. Internal Private Note (internalPrivateNote)
  const privateNoteVal =
    patch.internalPrivateNote !== undefined ? patch.internalPrivateNote : patch.privateNotes;
  if (privateNoteVal !== undefined) {
    payload.internalPrivateNote = String(privateNoteVal);
  }

  // 11. Trip Type (tripType) -> "round-trip" | "one-way"
  const tripTypeVal = patch.tripType || patch.type;
  if (tripTypeVal) {
    payload.tripType = tripTypeVal === "round_trip" ? "round-trip" : String(tripTypeVal);
  }

  // 12. Trip Reason (tripReason)
  const reasonVal = patch.tripReason !== undefined ? patch.tripReason : patch.reason;
  // Required on the server: an empty one is never sent (R3-5).
  if (reasonVal !== undefined && String(reasonVal).trim()) {
    payload.tripReason = String(reasonVal);
  }

  // 13. Passenger Seats (passengerSeats) -> number
  const seatsVal = patch.passengerSeats !== undefined ? patch.passengerSeats : patch.passengers;
  if (seatsVal !== undefined) {
    payload.passengerSeats = Number(seatsVal) || 1;
  }

  // 14. Payer Source (payerSource) -> Mongo ObjectId string
  let payerVal = patch.payerSource || patch.fundingSourceId;
  if (typeof payerVal === "object" && payerVal != null) {
    payerVal = payerVal._id || payerVal.id;
  }
  if (payerVal && isMongoId(String(payerVal))) {
    payload.payerSource = String(payerVal);
  }

  // 15. Program Context (programContext)
  const progVal = patch.programContext !== undefined ? patch.programContext : patch.source;
  if (progVal !== undefined) {
    payload.programContext = String(progVal);
  }

  // 16. Driver ID (driverId) -> Mongo ObjectId string, string ID or null
  if ("driverId" in patch) {
    let driverVal = patch.driverId;
    if (typeof driverVal === "object" && driverVal != null) {
      driverVal = driverVal._id || driverVal.id;
    }
    payload.driverId = driverVal ? String(driverVal) : null;
  }

  // 17. Booking Status (bookingStatus) & Approval (isApproved)
  if ("isApproved" in patch) {
    payload.isApproved = patch.isApproved;
  }
  if ("bookingStatus" in patch) {
    payload.bookingStatus = patch.bookingStatus;
  } else if ("status" in patch) {
    const s = String(patch.status).toLowerCase();
    if (DASHBOARD_TO_API_STATUS[s]) {
      payload.bookingStatus = DASHBOARD_TO_API_STATUS[s];
      // "confirmed" alone is an administrative status; an arrival is said so.
      if (s === "arrived") payload.markArrived = true;
    } else if (s === "approved") {
      payload.isApproved = "approved";
      payload.bookingStatus = "confirmed";
    } else if (s === "rejected") {
      // Decline: only for a trip still waiting for approval.
      payload.isApproved = "rejected";
      payload.bookingStatus = "cancelled";
    } else if (s === "cancelled") {
      // Cancel never touches the approval (no "rejected" flag).
      payload.bookingStatus = "cancelled";
    } else {
      payload.bookingStatus = patch.status;
    }
  }

  // Cancel reason: the server keeps it in the trip audit trail.
  const cancelReasonVal = patch.cancelReason ?? patch.cancellationReason;
  if (typeof cancelReasonVal === "string" && cancelReasonVal.trim()) {
    // A no-show needs noShowReason on the server (it refuses one without).
    if (payload.bookingStatus === "no-show") payload.noShowReason = cancelReasonVal.trim().slice(0, 500);
    else payload.cancellationReason = cancelReasonVal.trim().slice(0, 500);
  }

  // Cancel / no-show: optional staff note (saved on the audit entry).
  if (typeof patch.note === "string" && patch.note.trim()) {
    payload.note = patch.note.trim().slice(0, CANCEL_NOTE_MAX);
  }

  // Closed trip: an admin's reason for the correction (audit trail).
  if (typeof patch.correctionReason === "string" && patch.correctionReason.trim()) {
    payload.correctionReason = patch.correctionReason.trim().slice(0, 1000);
  }

  // Who chose the pickup time: "manual" survives a route / appointment change.
  if (patch.pickupTimeSource === "manual" || patch.pickupTimeSource === "suggested") {
    payload.pickupTimeSource = patch.pickupTimeSource;
  }

  // 18. Trip timestamps staff can correct ("yyyy-MM-dd HH:mm:ss", "" clears).
  for (const key of ["driverArrivedAt", "driverPicupAt", "driverDropOffAt"] as const) {
    if (key in patch) payload[key] = patch[key] ? String(patch[key]) : "";
  }

  // Fare is never sent: the server owns passengerCoPay / organizationContribution /
  // totalPrice and re-prices the booking itself when a pricing input changes.

  return payload;
};
