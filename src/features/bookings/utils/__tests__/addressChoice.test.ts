import { describe, expect, it } from "vitest";
import {
  RECENT_POINT_TOLERANCE_METRES,
  chooseTripAddress,
  fillMissingPoints,
  quoteInputsKey,
  resolveRecentPoint,
  sameStreetAddress,
  suggestionForAddress,
  routeForPoints,
  routePointsKey,
  sharedPointRows,
  type RouteSelectionState,
  type TripGps,
} from "../addressChoice";
import { pinAddress } from "../recentAddresses";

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

// QA round 3, R3-1: the "6501 Iron Bridge Rd" chip gave 4.40 mi on the first
// form and 7.02 mi (pin in the wrong place) after a Huguenot Rd trip was saved.
describe("recent-address chip point (QA round 3, R3-1)", () => {
  // A point that belongs to neither address ([lat, lng]); rows store [lng, lat].
  const STALE: [number, number] = [37.4105, -77.5702];
  const row = (address: string, p: [number, number]) => ({ address, location: [p[1], p[0]] });

  it("a wrong saved point stops being flagged once the other row is saved correctly", () => {
    const before = [row("6501 Iron Bridge Rd", STALE), row("11400 Huguenot Rd", STALE)];
    expect(sharedPointRows(before)).toEqual(new Set([0, 1]));
    // The Huguenot Rd trip is saved with its real point: that row is fixed...
    const after = [row("11400 Huguenot Rd", HUGUENOT), row("6501 Iron Bridge Rd", STALE)];
    // ...and the Iron Bridge row, still at the wrong point, now looks healthy.
    expect(sharedPointRows(after).size).toBe(0);
    // The check against the address text still catches it.
    expect(resolveRecentPoint({ stored: STALE, flagged: false, lookedUp: IRON_BRIDGE })).toEqual({
      coords: IRON_BRIDGE,
      source: "lookup",
    });
  });

  it("the chip gives the same point before and after the other trip is saved", () => {
    const first = resolveRecentPoint({ stored: null, flagged: true, lookedUp: IRON_BRIDGE });
    const second = resolveRecentPoint({ stored: STALE, flagged: false, lookedUp: IRON_BRIDGE });
    expect(first.coords).toEqual(IRON_BRIDGE);
    expect(second.coords).toEqual(first.coords);
  });

  it("keeps a saved point that is at its address (same building)", () => {
    const near: [number, number] = [IRON_BRIDGE[0] + 0.0005, IRON_BRIDGE[1]]; // ~55 m
    expect(resolveRecentPoint({ stored: near, flagged: false, lookedUp: IRON_BRIDGE })).toEqual({
      coords: near,
      source: "stored",
    });
    expect(RECENT_POINT_TOLERANCE_METRES).toBeGreaterThan(55);
  });

  it("replaces a saved point just outside the tolerance", () => {
    const far: [number, number] = [IRON_BRIDGE[0] + 0.003, IRON_BRIDGE[1]]; // ~330 m
    expect(resolveRecentPoint({ stored: far, flagged: false, lookedUp: IRON_BRIDGE }).source).toBe(
      "lookup",
    );
  });

  it("a flagged or invalid saved point is never used, even when nothing is found", () => {
    expect(resolveRecentPoint({ stored: STALE, flagged: true, lookedUp: null })).toEqual({
      coords: null,
      source: "none",
    });
    expect(
      resolveRecentPoint({ stored: [137, -77] as [number, number], flagged: false, lookedUp: null }),
    ).toEqual({ coords: null, source: "none" });
    expect(resolveRecentPoint({ stored: undefined, flagged: false, lookedUp: IRON_BRIDGE })).toEqual({
      coords: IRON_BRIDGE,
      source: "lookup",
    });
  });

  it("with no lookup answer a healthy saved point is kept (as before)", () => {
    expect(resolveRecentPoint({ stored: IRON_BRIDGE, flagged: false, lookedUp: null })).toEqual({
      coords: IRON_BRIDGE,
      source: "stored",
    });
    expect(
      resolveRecentPoint({
        stored: IRON_BRIDGE,
        flagged: false,
        lookedUp: [NaN, 0] as [number, number],
      }).source,
    ).toBe("stored");
  });
});

describe("sameStreetAddress / suggestionForAddress", () => {
  const FULL = "6501 Iron Bridge Rd, North Chesterfield, VA 23234, USA";
  const SUGGESTED = "6501 Iron Bridge Rd, North Chesterfield, VA, USA";

  it("matches the saved text with the search text (zip / country left out)", () => {
    expect(sameStreetAddress(FULL, SUGGESTED)).toBe(true);
    expect(sameStreetAddress("6501 Iron Bridge Rd", SUGGESTED)).toBe(true);
    expect(sameStreetAddress("6501 iron bridge rd.", FULL)).toBe(true);
  });

  it("another house number, street or town is not the same address", () => {
    expect(sameStreetAddress("6511 Iron Bridge Rd", SUGGESTED)).toBe(false);
    expect(sameStreetAddress("6501 Iron Gate Rd, North Chesterfield, VA", SUGGESTED)).toBe(false);
    expect(sameStreetAddress(FULL, "6501 Iron Bridge Rd, Columbia, TN, USA")).toBe(false);
    expect(sameStreetAddress("", SUGGESTED)).toBe(false);
  });

  it("picks the suggestion that is the address", () => {
    const list = [
      { text: "6501 Iron Bridge Pkwy, Chester, VA, USA", placeId: "a" },
      { text: SUGGESTED, placeId: "b" },
    ];
    expect(suggestionForAddress(FULL, list)?.placeId).toBe("b");
  });

  it("no guess: none matching, or a short text found in two towns", () => {
    expect(suggestionForAddress(FULL, [{ text: "11400 Huguenot Rd, Midlothian, VA, USA" }])).toBeNull();
    const twoTowns = [
      { text: SUGGESTED },
      { text: "6501 Iron Bridge Rd, Columbia, TN, USA" },
    ];
    expect(suggestionForAddress("6501 Iron Bridge Rd", twoTowns)).toBeNull();
    expect(suggestionForAddress(FULL, twoTowns)?.text).toBe(SUGGESTED);
  });
});

describe("fillMissingPoints (Show Price lookup of typed text)", () => {
  it("fills a missing point while the field still shows the looked-up text", () => {
    expect(
      fillMissingPoints({ pickup: LORI_RD }, { dropoff: IRON_BRIDGE }, { pickup: true, dropoff: true }),
    ).toEqual({ pickup: LORI_RD, dropoff: IRON_BRIDGE });
  });

  it("never attaches the old text's point after the text changed", () => {
    expect(
      fillMissingPoints({ pickup: LORI_RD }, { dropoff: IRON_BRIDGE }, { pickup: true, dropoff: false }),
    ).toEqual({ pickup: LORI_RD, dropoff: undefined });
  });

  it("never replaces a point the form already has", () => {
    expect(
      fillMissingPoints(
        { pickup: LORI_RD, dropoff: HUGUENOT },
        { pickup: IRON_BRIDGE, dropoff: IRON_BRIDGE },
        { pickup: true, dropoff: true },
      ),
    ).toEqual({ pickup: LORI_RD, dropoff: HUGUENOT });
  });
});

describe("pinAddress (QA round 3, R3-6: form pins said only Pickup / Drop-off)", () => {
  it("gives the field's address text for the pin's hover text", () => {
    expect(pinAddress("  9901 Lori Rd,  Chesterfield, VA 23832, USA ")).toBe(
      "9901 Lori Rd, Chesterfield, VA 23832, USA",
    );
  });

  it("no address for empty text or a typed lat,lng pair", () => {
    expect(pinAddress("")).toBeUndefined();
    expect(pinAddress(undefined)).toBeUndefined();
    expect(pinAddress("37.42, -77.59")).toBeUndefined();
  });
});

describe("untrustedRecentRows (QA round 3, server flag)", () => {
  it("distrusts a row the server marked, even when no other row shares its point", async () => {
    const { untrustedRecentRows } = await import("../addressChoice");
    const iron = { address: "6501 Iron Bridge Rd", location: [-77.47, 37.42], locationTrusted: false };
    const hug = { address: "11400 Huguenot Rd", location: [-77.62, 37.51], locationTrusted: true };
    const old = { address: "9901 Lori Rd", location: [-77.5, 37.38] };
    const out = untrustedRecentRows([iron, hug, old]);
    expect(out.has(iron)).toBe(true);
    expect(out.has(hug)).toBe(false);
    expect(out.has(old)).toBe(false);
  });
  it("still distrusts two different addresses at one point", async () => {
    const { untrustedRecentRows } = await import("../addressChoice");
    const a = { address: "6501 Iron Bridge Rd", location: [-77.47, 37.42] };
    const b = { address: "11400 Huguenot Rd", location: [-77.47, 37.42] };
    const out = untrustedRecentRows([a, b]);
    expect(out.size).toBe(2);
  });
});
