import { describe, expect, it } from "vitest";
import {
  countLabel,
  findScheduleConflicts,
  isUnassignedWork,
  routeStopText,
} from "../schedule";
import { mapApiBooking, mobilityLabel } from "@/features/bookings/utils/helpers";
import { tripStatusStyle, tripStatusSwatch } from "@/shared/components/ui/tripStatusConfig";
import {
  activeDutyDurationMs,
  formatDurationMs,
} from "@/features/drivers/utils/dutyLogHelpers";

const MOBILITY_ID = "64b7f0c2a1b2c3d4e5f6aaaa";
const booking = (over: Record<string, unknown> = {}) =>
  mapApiBooking({
    _id: "64b7f0c2a1b2c3d4e59a921c",
    bookingStatus: "assigned",
    serviceDate: "2026-12-22",
    pickupTime: "09:00 AM",
    ...over,
  } as any);

describe("QA round 5 #3: mobility is the same everywhere, never a guessed Ambulatory", () => {
  it("shows the populated mobility name", () => {
    const trip = booking({ mobilityRequirements: { _id: MOBILITY_ID, name: "Wheelchair" } });
    expect(trip.mobility).toBe("Wheelchair");
    expect(trip.mobilityId).toBe(MOBILITY_ID);
  });

  it("a bare id or a missing value is Unknown", () => {
    expect(booking({ mobilityRequirements: MOBILITY_ID }).mobility).toBe("Unknown");
    expect(booking({ mobilityRequirements: undefined }).mobility).toBe("Unknown");
    expect(mobilityLabel("")).toBe("Unknown");
    expect(mobilityLabel(undefined)).toBe("Unknown");
    expect(mobilityLabel("Walker")).toBe("Walker");
  });
});

const trip = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  status: "assigned",
  driverId: "driver-1",
  scheduledTime: "2026-12-22T09:00:00",
  ...over,
});
const oneHour = () => 60;

describe("QA round 5 #5: closed trips are not unassigned work", () => {
  it("cancelled, declined, no-show and completed trips without a driver are not listed", () => {
    expect(isUnassignedWork(trip("a", { driverId: undefined, status: "cancelled" }))).toBe(false);
    expect(
      isUnassignedWork(
        trip("b", { driverId: undefined, status: "pending_review", isApproved: "rejected" }),
      ),
    ).toBe(false);
    expect(isUnassignedWork(trip("c", { driverId: undefined, status: "no-show" }))).toBe(false);
    expect(isUnassignedWork(trip("d", { driverId: undefined, status: "completed" }))).toBe(false);
  });

  it("open trips with no driver, or waiting for review, still are", () => {
    expect(isUnassignedWork(trip("e", { driverId: undefined, status: "confirmed" }))).toBe(true);
    expect(isUnassignedWork(trip("f", { driverId: "null", status: "assigned" }))).toBe(true);
    expect(isUnassignedWork(trip("g", { status: "pending_review" }))).toBe(true);
    expect(isUnassignedWork(trip("h"))).toBe(false);
  });
});

describe("QA round 5 #6: conflicts", () => {
  it("two overlapping trips with no driver (one cancelled) are not conflicts", () => {
    const trips = [
      trip("a", { driverId: undefined }),
      trip("b", { driverId: undefined, status: "cancelled" }),
    ];
    expect(findScheduleConflicts(trips, oneHour).size).toBe(0);
  });

  it("the same driver on two overlapping open trips is a conflict", () => {
    const trips = [trip("a"), trip("b", { scheduledTime: "2026-12-22T09:30:00" })];
    expect([...findScheduleConflicts(trips, oneHour)].sort()).toEqual(["a", "b"]);
  });

  it("a cancelled trip never conflicts, even with the same driver", () => {
    const trips = [
      trip("a"),
      trip("b", { scheduledTime: "2026-12-22T09:30:00", status: "cancelled" }),
    ];
    expect(findScheduleConflicts(trips, oneHour).size).toBe(0);
  });

  it("different drivers do not conflict; the same vehicle does", () => {
    const a = trip("a", { vehicle: { plate: "VAN-1" } });
    const b = trip("b", { driverId: "driver-2", vehicle: { plate: "van-1 " } });
    const c = trip("c", { driverId: "driver-3" });
    expect([...findScheduleConflicts([a, b, c], oneHour)].sort()).toEqual(["a", "b"]);
  });

  it("back-to-back trips do not conflict", () => {
    const trips = [trip("a"), trip("b", { scheduledTime: "2026-12-22T10:00:00" })];
    expect(findScheduleConflicts(trips, oneHour).size).toBe(0);
  });
});

describe("QA round 5 #7: Route column shows addresses", () => {
  it("prefers the booked address text over coordinates", () => {
    const t = booking({
      pickupAddress: "11400 Huguenot Rd, Midlothian, VA",
      dropOffAddress: "6501 Iron Bridge Rd, Richmond, VA",
      pickupLocation: { type: "Point", coordinates: [-77.5074154, 37.3771879] },
      dropOffLocation: { type: "Point", coordinates: [-77.5, 37.4] },
    });
    expect(routeStopText(t as any, "pickup")).toBe("11400 Huguenot Rd, Midlothian, VA");
    expect(routeStopText(t as any, "dropoff")).toBe("6501 Iron Bridge Rd, Richmond, VA");
  });

  it("falls back to coordinates only when there is no text", () => {
    expect(routeStopText({ id: "x", pickup: "37.3771879, -77.5074154" }, "pickup")).toBe(
      "37.3771879, -77.5074154",
    );
  });
});

describe("QA round 5 #14: legend and badge share one colour map", () => {
  it("In Progress is the badge's green, not red", () => {
    expect(tripStatusStyle("in-progress").variant).toBe("solid_accent");
    expect(tripStatusSwatch("in-progress")).toBe("bg-accent");
    expect(tripStatusSwatch("in-progress")).not.toContain("urgent");
  });

  it("every status has a swatch in its badge colour", () => {
    expect(tripStatusSwatch("assigned")).toBe("bg-primary/40");
    expect(tripStatusSwatch("completed")).toBe("bg-accent/40");
    expect(tripStatusSwatch("no-show")).toBe("bg-urgent/40");
    expect(tripStatusSwatch("cancelled")).toBe("bg-ink-4/40");
    expect(tripStatusStyle("no-show").label).toBe("No Show");
  });
});

describe("QA round 5 #18: singular / plural", () => {
  it("1 booking, 2 bookings", () => {
    expect(countLabel(1, "booking")).toBe("1 booking");
    expect(countLabel(2, "booking")).toBe("2 bookings");
    expect(countLabel(0, "conflict")).toBe("0 conflicts");
  });
});

describe("QA round 5 #9: on-duty Duration across days", () => {
  it("a session open since 12/19 12:50 PM reads 2d+ on 12/22, not 0m", () => {
    const start = new Date(2026, 11, 19, 12, 50).getTime();
    const now = new Date(2026, 11, 22, 15, 0).getTime();
    const duty = {
      totalDurationMs: 0,
      sessions: [{ startTime: new Date(start).toISOString(), endTime: null, durationMs: 0 }],
    };
    expect(activeDutyDurationMs(duty, now)).toBe(now - start);
    expect(formatDurationMs(activeDutyDurationMs(duty, now))).toBe("3d 2h 10m");
  });

  it("without an open session it keeps the saved total", () => {
    expect(activeDutyDurationMs({ totalDurationMs: 90 * 60000, sessions: [] })).toBe(90 * 60000);
    expect(formatDurationMs(90 * 60000)).toBe("1h 30m");
    expect(formatDurationMs(5 * 60000)).toBe("5m");
  });
});
