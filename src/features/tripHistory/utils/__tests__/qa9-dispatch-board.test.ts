import { describe, expect, it } from "vitest";
import { cancelScopeOptions, daysAndTrips, totalCancelFee } from "@/features/bookings/utils/series";
import type { IBookingSeriesTrip } from "@/redux/api/bookingApi";
import { formatWallClock } from "@/utils/helpers";
import { isLongDuty } from "@/features/drivers/utils/dutyLogHelpers";
import { actualRideMinutes, buildRunSheet, emptyMiles, isDrivenTrip, dutyHours } from "../runSheet";
import { canAssignInSchedule, scheduleBuckets } from "../schedule";

const at = (hhmm: string) => `2026-12-24T${hhmm}:00`;
const trip = (id: string, hhmm: string) => ({ id, scheduledTime: at(hhmm), status: "assigned" });
const leg = (minutes: number | null, miles: number | null = 5) => ({ minutes, miles });
const kinds = (s: { kind: string }[]) => s.map((x) => x.kind);

describe("run sheet", () => {
  it("uses the road time for the trip, the empty drive and the depot", () => {
    const routes = {
      pullOut: leg(20, 9),
      pullIn: leg(25, 11),
      trips: { a: leg(30), b: leg(18) },
      empty: { b: leg(10, 4) },
    };
    const s = buildRunSheet([trip("a", "08:00"), trip("b", "10:00")], routes);
    expect(kinds(s)).toEqual(["pullout", "trip", "gap", "trip", "pullin"]);
    expect(s[0]).toMatchObject({ time: new Date(at("07:40")) });
    expect(s[1]).toMatchObject({ end: new Date(at("08:42")) });
    expect(s[2]).toMatchObject({ standbyMins: 68 });
    expect(s[4]).toMatchObject({ time: new Date(at("10:55")) });
    expect(emptyMiles(routes)).toBe(24);
  });

  it("does not make up a depot time", () => {
    const s = buildRunSheet([trip("a", "08:00")], { trips: {}, empty: {} });
    expect(s[0]).toMatchObject({ kind: "pullout", time: null });
    expect(s[2]).toMatchObject({ kind: "pullin", time: null });
    expect(emptyMiles({ trips: {}, empty: {} })).toBeNull();
  });

  it("warns when the drive is longer than the gap, and when trips overlap", () => {
    const run = (next: string) =>
      kinds(
        buildRunSheet([trip("a", "08:00"), trip("b", next)], {
          trips: { a: leg(30), b: leg(30) },
          empty: { b: leg(15) },
        }),
      )[2];
    expect(run("08:50")).toBe("tight");
    expect(run("08:30")).toBe("overlap");
    expect(run("09:00")).toBe("gap");
  });

  it("leaves out trips nobody drives, keeps finished ones", () => {
    expect(isDrivenTrip({ id: "1", status: "no-show" })).toBe(false);
    expect(isDrivenTrip({ id: "1", status: "cancelled" })).toBe(false);
    expect(isDrivenTrip({ id: "1", status: "completed" })).toBe(true);
  });

  it("actual ride length needs both stamps", () => {
    expect(
      actualRideMinutes({ driverPicupAt: "2026-12-24 08:05:00", driverDropOffAt: "2026-12-24 08:37:00" }),
    ).toBe(32);
    expect(actualRideMinutes({ driverPicupAt: "2026-12-24 08:05:00", driverDropOffAt: "" })).toBeNull();
  });
});

describe("dispatch board", () => {
  it("puts every trip in exactly one box", () => {
    const trips = [
      { id: "1", status: "assigned", rawStatus: "assigned", driverId: "d" },
      { id: "2", status: "pending_review", rawStatus: "pending" },
      { id: "3", status: "in-progress", rawStatus: "in-progress", driverId: "d" },
      { id: "4", status: "completed", driverId: "d" },
      { id: "5", status: "cancelled" },
      { id: "6", status: "no-show", driverId: "d" },
      { id: "7", status: "confirmed", rawStatus: "confirmed" },
    ];
    const b = scheduleBuckets(trips);
    expect(b).toEqual({ assigned: 1, unassigned: 2, inProgress: 1, completed: 1, closed: 2 });
    expect(Object.values(b).reduce((x, y) => x + y, 0)).toBe(trips.length);
  });

  it("only offers bulk assign for approved trips that have not started", () => {
    const ok = { id: "1", status: "confirmed", rawStatus: "confirmed", isApproved: "approved" };
    expect(canAssignInSchedule(ok)).toBe(true);
    expect(canAssignInSchedule({ ...ok, awaitingWillCall: true })).toBe(false);
    expect(canAssignInSchedule({ ...ok, isApproved: "pending", rawStatus: "pending" })).toBe(false);
    expect(canAssignInSchedule({ ...ok, status: "arrived" })).toBe(false);
    expect(canAssignInSchedule({ ...ok, rawStatus: "trip-started" })).toBe(false);
  });
});

describe("cancel scope", () => {
  const t = (id: string, serviceDate: string, scopes: string[]) =>
    ({
      id,
      serviceDate,
      scopes,
      cancelFee: { passengerCoPay: 1, organizationContribution: 9, totalPrice: 10 },
    }) as unknown as IBookingSeriesTrip;
  const trips = [
    t("a", "2026-12-23", ["series"]),
    t("b", "2026-12-24", ["both", "future", "series"]),
    t("c", "2026-12-24", ["both", "future", "series"]),
    t("d", "2026-12-25", ["future", "series"]),
  ];

  it("starts on this trip only and names how many each choice cancels", () => {
    expect(cancelScopeOptions(trips).map((o) => [o.scope, o.count])).toEqual([
      ["one", 1],
      ["both", 2],
      ["future", 3],
      ["series", 4],
    ]);
    expect(daysAndTrips(trips)).toBe("3 days, 4 trips");
    expect(totalCancelFee(trips)).toEqual({ passenger: 4, payer: 36, total: 40 });
  });

  it("asks nothing for a single trip and skips choices that add nothing", () => {
    expect(cancelScopeOptions([t("a", "2026-12-24", ["both", "future", "series"])])).toEqual([]);
    expect(cancelScopeOptions(trips.slice(1, 3)).map((o) => o.scope)).toEqual(["one", "both"]);
  });
});

it("flags a 79 hour duty session, not a normal shift", () => {
  expect(isLongDuty(79 * 3_600_000)).toBe(true);
  expect(isLongDuty(12 * 3_600_000)).toBe(false);
});

it("shows the booked pickup time whatever the browser's time zone", () => {
  expect(formatWallClock(new Date("2026-12-24T08:00:00"))).toBe("8:00 AM");
  expect(formatWallClock(new Date("2026-12-24T12:05:00"))).toBe("12:05 PM");
  expect(formatWallClock(new Date("2026-12-24T00:30:00"))).toBe("12:30 AM");
});

it("ends duty with the trip that ends last, not the one that starts last", () => {
  const s = buildRunSheet([trip("a", "08:00"), trip("b", "08:10")], {
    trips: { a: leg(80), b: leg(10) },
    empty: {},
  });
  expect(dutyHours(s)).toEqual({ start: new Date(at("08:00")), end: new Date(at("09:32")) });
});
