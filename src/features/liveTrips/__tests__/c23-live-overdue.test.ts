// Client 23 Dec 2026: closed trips leave Live Trips; unresolved trips from
// earlier days stay, in a separate "Overdue" section, until dispatch acts.
process.env.TZ = "Asia/Dhaka";

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { mapApiBooking } from "@/features/bookings/utils/helpers";
import { businessNow } from "@/features/bookings/utils/businessTime";
import { LIVE_TRIP_STATUSES, splitLiveTrips } from "../utils/liveTrips";

// 03:00 UTC on Dec 24 = 22:00 on Dec 23 in Virginia (already the 24th in Dhaka).
const NOW = businessNow(new Date("2026-12-24T03:00:00Z"));
const trip = (id: string, bookingStatus: string, serviceDate: string, extra: Record<string, unknown> = {}) => ({
  id,
  rawStatus: bookingStatus,
  driverId: "d1",
  serviceDate,
  ...extra,
});
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe("splitLiveTrips", () => {
  it("puts open trips from earlier days under Overdue, today's under Today, order kept", () => {
    const out = splitLiveTrips(
      [
        trip("old2", "assigned", "2026-11-30"),
        trip("old1", "trip-started", "2026-12-22"),
        trip("t1", "in-progress", "2026-12-23"),
        trip("t2", "confirmed", "2026-12-23"),
        trip("late", "in-progress", "2026-12-24"),
      ],
      NOW,
    );
    expect(ids(out.overdue)).toEqual(["old2", "old1"]);
    expect(ids(out.current)).toEqual(["t1", "t2", "late"]);
  });

  it("every open status from an earlier day is overdue", () => {
    for (const s of LIVE_TRIP_STATUSES) {
      expect(ids(splitLiveTrips([trip(s, s, "2026-12-20")], NOW).overdue)).toEqual([s]);
    }
  });

  // QA 23 Dec retest: a driverless trip from an earlier day is now Overdue
  // (q7-live-overdue-no-driver.test.ts); today's driverless trip still is not live.
  it("closed trips are in neither section, whatever the day; today's driverless trip neither", () => {
    const closed = ["trip-completed", "completed", "cancelled", "no-show", "pending"].flatMap((s) => [
      trip(`${s}-old`, s, "2026-12-20"),
      trip(`${s}-today`, s, "2026-12-23"),
    ]);
    const out = splitLiveTrips([...closed, trip("nodriver", "assigned", "2026-12-23", { driverId: null })], NOW);
    expect(out).toEqual({ overdue: [], current: [] });
  });

  it("a trip dispatch closes leaves the list on the next refresh", () => {
    const before = splitLiveTrips([trip("x", "assigned", "2026-12-21")], NOW);
    expect(ids(before.overdue)).toEqual(["x"]);
    const after = splitLiveTrips([trip("x", "no-show", "2026-12-21")], NOW);
    expect(after.overdue).toEqual([]);
  });

  it("works on mapped API bookings (rawStatus / serviceDate from the server)", () => {
    const b = mapApiBooking({
      _id: "b1",
      bookingStatus: "assigned",
      serviceDate: "2026-12-22",
      driverId: { _id: "d1", firstName: "A", lastName: "B" },
      userId: { _id: "u1", firstName: "R", lastName: "S" },
    } as any);
    expect(ids(splitLiveTrips([b], NOW).overdue)).toEqual([b.id]);
  });

  it("no trips: both sections empty", () => {
    expect(splitLiveTrips(undefined, NOW)).toEqual({ overdue: [], current: [] });
  });
});

describe("Live Trips page", () => {
  const src = readFileSync(resolve(__dirname, "../LiveTripsPage.tsx"), "utf8");
  it("shows an Overdue section with a count only when there are overdue trips", () => {
    expect(src).toMatch(/overdueTrips\.length > 0 && \(/);
    expect(src).toContain("Overdue ({overdueTrips.length})");
    expect(src).toContain("splitLiveTrips");
  });
});
