import { describe, expect, it } from "vitest";
import {
  MAP_COLORS,
  LEGEND_ROW_HEIGHT,
  LEGEND_TOP,
  PIN_PATH,
  PIN_SCREEN_HEIGHT,
  legendFitPadding,
  legendItems,
  tripPinMarkerOptions,
  tripPinSpec,
  tripPinTitle,
} from "../tripMarkers";

describe("tripPinSpec", () => {
  it("pickup is a green P, drop-off a red D", () => {
    expect(tripPinSpec("pickup")).toMatchObject({
      label: "P",
      name: "Pickup",
      color: MAP_COLORS.pickup,
    });
    expect(tripPinSpec("dropoff")).toMatchObject({
      label: "D",
      name: "Drop-off",
      color: MAP_COLORS.dropoff,
    });
    expect(MAP_COLORS.pickup).not.toBe(MAP_COLORS.dropoff);
  });

  it("stops are numbered grey pins", () => {
    expect(tripPinSpec("stop", 0)).toMatchObject({
      label: "1",
      name: "Stop 1",
      color: MAP_COLORS.stop,
    });
    expect(tripPinSpec("stop", 2)).toMatchObject({ label: "3", name: "Stop 3" });
  });

  it("pickup and drop-off draw above stops", () => {
    expect(tripPinSpec("pickup").zIndex).toBeGreaterThan(tripPinSpec("stop").zIndex);
    expect(tripPinSpec("dropoff").zIndex).toBeGreaterThan(tripPinSpec("stop").zIndex);
  });
});

describe("tripPinTitle", () => {
  it("names the place, its address and time", () => {
    expect(tripPinTitle("pickup", { address: "12 Main St", time: "9:30 AM" })).toBe(
      "Pickup: 12 Main St · 9:30 AM",
    );
    expect(tripPinTitle("dropoff", { address: " 5 Oak Ave " })).toBe("Drop-off: 5 Oak Ave");
    expect(tripPinTitle("stop", { index: 1 })).toBe("Stop 2");
  });

  it("never ends in a bare colon or dot", () => {
    expect(tripPinTitle("pickup", { address: "", time: "" })).toBe("Pickup");
    expect(tripPinTitle("dropoff", { address: { lat: 1 }, time: null })).toBe("Drop-off");
    expect(tripPinTitle("pickup", { time: "8:00 AM" })).toBe("Pickup · 8:00 AM");
  });
});

describe("legendItems", () => {
  it("lists only what the map shows, in a fixed order", () => {
    expect(legendItems({ driver: true, dropoff: true, pickup: true }).map((i) => i.label)).toEqual([
      "Pickup",
      "Drop-off",
      "Driver",
    ]);
    expect(legendItems({ pickup: true, stop: true, dropoff: false }).map((i) => i.kind)).toEqual([
      "pickup",
      "stop",
    ]);
    expect(legendItems({})).toEqual([]);
  });

  it("trip places are pins, the driver a dark-ringed dot", () => {
    const [pickup, dropoff, driver] = legendItems({ pickup: true, dropoff: true, driver: true });
    expect(pickup).toMatchObject({ shape: "pin", glyph: "P", color: MAP_COLORS.pickup });
    expect(dropoff).toMatchObject({ shape: "pin", glyph: "D", color: MAP_COLORS.dropoff });
    expect(driver).toMatchObject({ shape: "dot", ring: MAP_COLORS.driverRing });
  });
});

describe("tripPinMarkerOptions", () => {
  class Point {
    constructor(
      public x: number,
      public y: number,
    ) {}
  }
  const google = { maps: { Point } };

  it("builds a labelled pin anchored at its tip", () => {
    const opts = tripPinMarkerOptions(google, "dropoff", {
      position: { lat: 1, lng: 2 },
      address: "5 Oak Ave",
    });
    expect(opts.position).toEqual({ lat: 1, lng: 2 });
    expect(opts.title).toBe("Drop-off: 5 Oak Ave");
    expect(opts.label.text).toBe("D");
    expect(opts.icon).toMatchObject({ path: PIN_PATH, fillColor: MAP_COLORS.dropoff });
    expect(opts.icon.anchor).toEqual(new Point(12, 34));
    expect(opts.zIndex).toBe(tripPinSpec("dropoff").zIndex);
  });
});

describe("legendFitPadding (QA round 3, R3-6: the legend covered the D pin)", () => {
  it("keeps the northernmost pin wholly below the legend", () => {
    const padding = legendFitPadding(40);
    // fitBounds puts the top point at least `top` px down; the pin is drawn above it.
    const pinTop = padding.top - PIN_SCREEN_HEIGHT;
    expect(pinTop).toBeGreaterThan(LEGEND_TOP + LEGEND_ROW_HEIGHT);
    expect(padding).toMatchObject({ right: 40, bottom: 40, left: 40 });
  });

  it("holds for a small base padding (bookings side panel uses 25)", () => {
    const padding = legendFitPadding(25);
    expect(padding.top - PIN_SCREEN_HEIGHT).toBeGreaterThan(LEGEND_TOP + LEGEND_ROW_HEIGHT);
    expect(padding.left).toBe(25);
  });

  it("reserves more for a legend that wraps to two rows, and never less than base", () => {
    expect(legendFitPadding(40, 2).top).toBeGreaterThan(legendFitPadding(40, 1).top);
    expect(legendFitPadding(200).top).toBe(200);
  });
});
