export type FundingSection =
  | "general"
  | "eligibility"
  | "programRules"
  | "geofence"
  | "spaceTypes"
  | "pricing"
  | "copay"
  | "cancellation"
  | "reporting";

export interface TripReasonRule {
  id: string;
  name: string;
  insideAllowed: boolean;
  outsideAllowed: boolean;
  maximumMiles: number;
}

export interface SpaceTypeRule {
  id: string;
  /**
   * Mobility `_id`. The pricing engine resolves the billing class by this id,
   * so a mapping without it is never applied to a trip.
   */
  mobilityId: string;
  /** Mobility name, kept as the display label. */
  spaceType: string;
  billingClass: string;
  enabled: boolean;
}

/** UI + API contract methods (`base_plus_mile` / `mileage_bracket` kept as aliases). */
export type PricingMethod =
  | "flat_rate"
  | "per_mile"
  | "base_plus_mile"
  | "base_plus_additional_mileage"
  | "mileage_bracket"
  | "mileage_brackets";

export type MileageRounding = "none" | "nearest" | "up" | "down";

/** One "Mileage rounding" + number row. Typing 6.5 → 7 (round up); below .5 → round down. */
export interface MileageRoundingRuleRow {
  id: string;
  mode: MileageRounding;
  miles: number | null;
}
export type MileageSource = "calculated_route" | "actual_gps" | "straight_line";

export interface MileageBracket {
  id: string;
  from: number;
  /** `null` = open-ended ("and above"). Only the last bracket may be open. */
  to: number | null;
  amount: number;
}

export interface PricingRule {
  id: string;
  name: string;
  billingClass: string;
  area: "inside" | "outside" | "both";
  method: PricingMethod;
  flatRate: number;
  includedMiles: number;
  baseRate: number;
  extraMileRate: number;
  brackets: MileageBracket[];
}

export type GeofenceGeometry = {
  type: "Polygon" | "MultiPolygon";
  coordinates: unknown;
};

/** Lightweight list row — heavy coordinates must never sit in React state. */
export interface GeofenceEntry {
  id: string;
  name: string;
  geometryType: "Polygon" | "MultiPolygon";
  isActive: boolean;
  sourceFileName?: string;
}

/** File chip only — GeoJSON is sent as multipart `file` on save (server extracts fences). */
export interface GeofenceFileChip {
  id: string;
  name: string;
  sizeBytes: number;
}

export interface FundingSourceDraft {
  name: string;
  organizationType: string;
  programName: string;
  effectiveFrom: string;
  effectiveUntil: string;
  /** IANA time zone the program operates in ("" = server default). */
  timezone: string;
  description: string;
  isActive: boolean;
  /** 100% free: riders under this source pay no co-pay. Stored on the Funding Source. */
  isFullyCovered: boolean;
  authorizationRequired: boolean;
  monthlyTripLimit: number;
  /** Max trips per rider per service day (0 = unlimited). */
  dailyTripLimit: number;
  overrideAllowed: boolean;
  riderEligibilityNotes: string;
  extraStopsAllowed: boolean;
  companionsAllowed: boolean;
  maximumCompanions: number;
  companionCharge: number;
  /** Hours before pickup a booking must be made (0 = no limit). */
  advanceBookingHoursInside: number;
  advanceBookingHoursOutside: number;
  /** Minutes the passenger should arrive before the appointment (pickup suggestion). */
  arrivalBufferMinutes: number;
  /** Meters the driver's GPS may be from pickup / drop-off for Arrived / Drop off. */
  gpsArrivalToleranceMeters: number;
  tripReasons: TripReasonRule[];
  geofences: GeofenceEntry[];
  geofenceFiles: GeofenceFileChip[];
  mileageRounding: MileageRounding;
  /** Decimal places billing miles round to (0 = whole miles). */
  mileagePrecision: number;
  mileageRoundingRules: MileageRoundingRuleRow[];
  billingMileageSource: MileageSource;
  spaceTypes: SpaceTypeRule[];
  pricingRules: PricingRule[];
  insideCopay: number;
  outsideCopay: number;
  authorizeAtBooking: boolean;
  captureOnCompletion: boolean;
  freeCancellationHours: number;
  lateCancellationPassengerCharge: number;
  lateCancellationFundingCharge: number;
  noShowPassengerCharge: number;
  noShowFundingCharge: number;
  reportName: string;
  reportFields: string[];
  complaintSlaHours: number;
  incidentSlaHours: number;
}
