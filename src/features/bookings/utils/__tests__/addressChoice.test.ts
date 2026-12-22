import { describe, expect, it } from "vitest";
import {
  chooseTripAddress,
  quoteInputsKey,
  routeForPoints,
  routePointsKey,
  sharedPointRows,
  type RouteSelectionState,
  type TripGps,
} from "../addressChoice";

// QA 2026-12-22 Bug 2 places ([lat, lng] as the form keeps them).
const LORI_RD: [number, number] = [37.3769, -77.5059];
const IRON_BRIDGE: [number, number] = [37.4376, -77.4568];
const HUGUENOT: [number, number] = [37.5181, -77.6146];
const ll = (p?: [number, number]) => (p ? { lat: p[0], lng: p[1] } : null);

const quoteKey = (gps: TripGps, dropoff: string, routeOutbound: number | null) =>
  quoteInputsKey({
    pickup: "9901 Lori Rd",
    dropoff,
    stops: [],
    gps,
    stopsGps: [],
    routeOutbound,
    routeReturn: null,
    other: ["county", "one-way"],
  });

describe("choosing a different drop-off (Bug 2)", () => {
  it("replaces the drop-off coordinates and keeps the pickup", () => {
    const afterFirst = chooseTripAddress({ pickup: LORI_RD }, "dropoff", IRON_BRIDGE);
    const afterSecond = chooseTripAddress(afterFirst, "dropoff", HUGUENOT);
    expect(afterSecond).toEqual({ pickup: LORI_RD, dropoff: HUGUENOT });
    expect(afterFirst.dropoff).toEqual(IRON_BRIDGE); // not mutated
  });

  it("drops the old point when the new address has no usable coordinates", () => {
    const gps = { pickup: LORI_RD, dropoff: IRON_BRIDGE };
    expect(chooseTripAddress(gps, "dropoff", null).dropoff).toBeUndefined();
    expect(chooseTripAddress(gps, "dropoff", [NaN, 1]).dropoff).toBeUndefined();
    expect(chooseTripAddress(gps, "dropoff", [123, 37]).dropoff).toBeUndefined();
  });

  it("clears the old route, so its 7.02 mi and drive time are not sent", () => {
    const first = routePointsKey(ll(LORI_RD), null, ll(IRON_BRIDGE));
    const oldRoute: RouteSelectionState = {
      status: "ready",
      outbound: 7.02,
      return: null,
      outboundMinutes: 14,
      pointsKey: first,
    };
    expect(routeForPoints(oldRoute, first, true)).toBe(oldRoute);

    const second = routePointsKey(ll(LORI_RD), null, ll(HUGUENOT));
    expect(second).not.toBe(first);
    const now = routeForPoints(oldRoute, second, true);
    expect(now).toMatchObject({ status: "loading", outbound: null, return: null, outboundMinutes: null });

    // A route without a key (from before the points were known) never counts.
    expect(routeForPoints({ ...oldRoute, pointsKey: undefined }, second, true).status).toBe("loading");
    expect(routeForPoints(oldRoute, routePointsKey(ll(LORI_RD), null, null), false).status).toBe("idle");
  });

  it("changes the quote key, so the old price is dropped and a late answer ignored", () => {
    const a = quoteKey({ pickup: LORI_RD, dropoff: IRON_BRIDGE }, "6501 Iron Bridge Rd", 7.02);
    // Same text, new point (or same point, new text): both are new inputs.
    expect(quoteKey({ pickup: LORI_RD, dropoff: HUGUENOT }, "6501 Iron Bridge Rd", 7.02)).not.toBe(a);
    expect(quoteKey({ pickup: LORI_RD, dropoff: IRON_BRIDGE }, "11400 Huguenot Rd", 7.02)).not.toBe(a);
    // Route cleared while the map loads: also a different key.
    expect(quoteKey({ pickup: LORI_RD, dropoff: IRON_BRIDGE }, "6501 Iron Bridge Rd", null)).not.toBe(a);
    expect(quoteKey({ pickup: LORI_RD, dropoff: IRON_BRIDGE }, " 6501 Iron Bridge Rd ", 7.02)).toBe(a);
  });
});

describe("sharedPointRows", () => {
  // Server rows are [lng, lat].
  const row = (address: string, p: [number, number]) => ({ address, location: [p[1], p[0]] });

  it("flags two different addresses saved at one point", () => {
    const rows = [
      row("6501 Iron Bridge Rd, Chesterfield, VA", IRON_BRIDGE),
      row("11400 Huguenot Rd, Midlothian, VA", IRON_BRIDGE),
      row("9901 Lori Rd, Chesterfield, VA", LORI_RD),
    ];
    expect([...sharedPointRows(rows)].sort()).toEqual([0, 1]);
  });

  it("leaves distinct points and same-address spellings alone", () => {
    const rows = [
      row("6501 Iron Bridge Rd, Chesterfield, VA", IRON_BRIDGE),
      row("6501 iron bridge rd chesterfield va", IRON_BRIDGE),
      row("11400 Huguenot Rd, Midlothian, VA", HUGUENOT),
      { address: "bad", location: "x" },
    ];
    expect(sharedPointRows(rows).size).toBe(0);
  });
});
