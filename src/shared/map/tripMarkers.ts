/**
 * One look for trip points on every dashboard map (QA 2026-12-22: "which
 * point is the pickup and which is the drop-off?").
 *
 *  - Pickup   = green pin "P"   (accent)
 *  - Drop-off = red pin "D"     (urgent)
 *  - Stop     = grey pin "1", "2", … (ink-4)
 *  - Driver   = round badge (initials) with a dark ring, never a pin — see TripMap.
 *
 * Pure helpers (colour, label, tooltip, legend rows) are unit tested; the
 * Google-specific part only turns them into google.maps.Marker options.
 */

export type TripPinKind = "pickup" | "dropoff" | "stop";
export type LegendKind =
  TripPinKind | "driver" | "trackStart" | "trackEnd" | "trackPoint" | "otherTrip";

/** Tailwind tokens (tailwind.config.js) used by the map pins. */
export const MAP_COLORS = {
  pickup: "#0F6E56", // accent
  dropoff: "#E5484D", // urgent
  stop: "#5F6B7A", // ink-4
  driver: "#2969CD", // primary
  outline: "#FFFFFF",
  /** Dark ring round driver badges: never mistaken for a white-edged trip pin. */
  driverRing: "#121826", // ink
} as const;

/** Pins sit above route lines and driver badges. */
export const PIN_Z_INDEX: Record<TripPinKind, number> = {
  pickup: 1002,
  dropoff: 1001,
  stop: 1000,
};

/** Teardrop pin, 24 × 34 units, tip at (12, 34). */
export const PIN_PATH = "M12 0C5.4 0 0 5.4 0 12c0 9 12 22 12 22s12-13 12-22C24 5.4 18.6 0 12 0z";
export const PIN_WIDTH = 24;
export const PIN_HEIGHT = 34;

export interface TripPinSpec {
  kind: TripPinKind;
  color: string;
  /** Letter / number drawn in the pin. */
  label: string;
  /** "Pickup", "Drop-off", "Stop 2". */
  name: string;
  scale: number;
  zIndex: number;
}

/** Colour, label and name of one pin. `index` is the stop's 0-based position. */
export const tripPinSpec = (kind: TripPinKind, index = 0): TripPinSpec => {
  if (kind === "pickup") {
    return {
      kind,
      color: MAP_COLORS.pickup,
      label: "P",
      name: "Pickup",
      scale: 1.05,
      zIndex: PIN_Z_INDEX.pickup,
    };
  }
  if (kind === "dropoff") {
    return {
      kind,
      color: MAP_COLORS.dropoff,
      label: "D",
      name: "Drop-off",
      scale: 1.05,
      zIndex: PIN_Z_INDEX.dropoff,
    };
  }
  const n = String(index + 1);
  return {
    kind,
    color: MAP_COLORS.stop,
    label: n,
    name: `Stop ${n}`,
    scale: 0.9,
    zIndex: PIN_Z_INDEX.stop,
  };
};

const clean = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Hover text of a pin: "Pickup: 12 Main St · 9:30 AM". Address / time are
 * left out when unknown, so it never ends in a bare ":" or "·".
 */
export const tripPinTitle = (
  kind: TripPinKind,
  opts: { index?: number; address?: unknown; time?: unknown } = {},
): string => {
  const { name } = tripPinSpec(kind, opts.index);
  const address = clean(opts.address);
  const time = clean(opts.time);
  const head = address ? `${name}: ${address}` : name;
  return time ? `${head} · ${time}` : head;
};

export interface LegendItem {
  kind: LegendKind;
  label: string;
  color: string;
  /** pin = trip place, dot = driver / track / other trip. */
  shape: "pin" | "dot";
  /** Glyph drawn in the swatch (pins and start/end). */
  glyph?: string;
  /** Swatch edge colour (default white). */
  ring?: string;
}

const LEGEND: Record<LegendKind, LegendItem> = {
  pickup: { kind: "pickup", label: "Pickup", color: MAP_COLORS.pickup, shape: "pin", glyph: "P" },
  dropoff: {
    kind: "dropoff",
    label: "Drop-off",
    color: MAP_COLORS.dropoff,
    shape: "pin",
    glyph: "D",
  },
  stop: { kind: "stop", label: "Stop (1, 2…)", color: MAP_COLORS.stop, shape: "pin" },
  driver: {
    kind: "driver",
    label: "Driver",
    color: MAP_COLORS.driver,
    shape: "dot",
    ring: MAP_COLORS.driverRing,
  },
  otherTrip: { kind: "otherTrip", label: "Other trips", color: MAP_COLORS.driver, shape: "dot" },
  trackStart: {
    kind: "trackStart",
    label: "Start",
    color: MAP_COLORS.pickup,
    shape: "dot",
    glyph: "S",
  },
  trackEnd: { kind: "trackEnd", label: "End", color: MAP_COLORS.dropoff, shape: "dot", glyph: "E" },
  trackPoint: { kind: "trackPoint", label: "GPS point", color: MAP_COLORS.driver, shape: "dot" },
};

const LEGEND_ORDER: LegendKind[] = [
  "pickup",
  "stop",
  "dropoff",
  "driver",
  "otherTrip",
  "trackStart",
  "trackEnd",
  "trackPoint",
];

/** Legend rows for what a map actually shows, in a fixed order. */
export const legendItems = (shown: Partial<Record<LegendKind, boolean>>): LegendItem[] =>
  LEGEND_ORDER.filter((kind) => shown[kind]).map((kind) => LEGEND[kind]);

/**
 * The legend box (MapLegend, top-left of the map): 8px from the top, one row
 * of chips ~27px high, each further wrapped row ~21px.
 */
export const LEGEND_TOP = 8;
export const LEGEND_ROW_HEIGHT = 27;
export const LEGEND_EXTRA_ROW_HEIGHT = 21;

/** Screen height of the tallest trip pin (its tip is the map point). */
export const PIN_SCREEN_HEIGHT = Math.ceil(PIN_HEIGHT * 1.05) + 2;

/**
 * fitBounds padding for a map with the legend (QA round 3, R3-6: the legend
 * covered the "D" pin). A pin is drawn above its point, so the top padding is
 * the legend's bottom edge + one pin + a small gap: the northernmost pin then
 * sits wholly below the legend wherever it is. Other sides keep `base`.
 */
export const legendFitPadding = (base = 40, legendRows = 1) => {
  const rows = Math.max(1, Math.floor(legendRows));
  const legendBottom = LEGEND_TOP + LEGEND_ROW_HEIGHT + (rows - 1) * LEGEND_EXTRA_ROW_HEIGHT;
  return {
    top: Math.max(base, legendBottom + PIN_SCREEN_HEIGHT + 4),
    right: base,
    bottom: base,
    left: base,
  };
};

/** Minimal slice of the Google Maps namespace the pins need. */
interface GooglePointNs {
  maps: { Point: new (x: number, y: number) => unknown };
}

/**
 * google.maps.Marker options for a trip pin (legacy Marker + SVG symbol, like
 * the rest of the dashboard). Spread extra options (e.g. `map`) in after.
 */
export const tripPinMarkerOptions = (
  google: GooglePointNs,
  kind: TripPinKind,
  opts: {
    position: { lat: number; lng: number };
    index?: number;
    address?: unknown;
    time?: unknown;
  },
) => {
  const spec = tripPinSpec(kind, opts.index);
  return {
    position: opts.position,
    title: tripPinTitle(kind, opts),
    zIndex: spec.zIndex,
    label: { text: spec.label, color: MAP_COLORS.outline, fontSize: "12px", fontWeight: "700" },
    icon: {
      path: PIN_PATH,
      scale: spec.scale,
      fillColor: spec.color,
      fillOpacity: 1,
      strokeColor: MAP_COLORS.outline,
      strokeWeight: 2,
      anchor: new google.maps.Point(PIN_WIDTH / 2, PIN_HEIGHT),
      labelOrigin: new google.maps.Point(PIN_WIDTH / 2, 12),
    },
  };
};
