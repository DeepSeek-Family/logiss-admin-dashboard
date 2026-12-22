// QA round 5 #1 / #2: Live Trips showed "0 active trips" and made-up times
// and activity. These tests fail on the old page.
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { mapApiBooking } from "@/features/bookings/utils/helpers";
import {
  LIVE_TRIP_STATUSES,
  driverLocationState,
  isLiveTrip,
  liveActivityRows,
  orDash,
} from "../utils/liveTrips";

const booking = (extra: Record<string, unknown>) =>
  ({
    _id: "64b0000000000000000000aa",
    serviceDate: "2026-12-22",
    pickupTime: "",
    isApproved: "approved",
    driverId: { _id: "64b000000000000000000001", firstName: "Test", lastName: "Driver" },
    ...extra,
  }) as any;

describe("Live Trips: which trips are listed", () => {
  it("every active server status is live, with or without GPS / vehicle", () => {
    for (const bookingStatus of LIVE_TRIP_STATUSES) {
      expect(isLiveTrip(mapApiBooking(booking({ bookingStatus })))).toBe(true);
      expect(
        isLiveTrip(mapApiBooking(booking({ bookingStatus, vehicle: null, driverLastLocation: undefined }))),
      ).toBe(true);
    }
    // The QA trip: En Route, still awaiting approval -> status shows Pending Review, still live.
    expect(isLiveTrip(mapApiBooking(booking({ bookingStatus: "in-progress", isApproved: "pending" })))).toBe(true);
  });

  it("finished, cancelled, no-show and driverless trips leave the list", () => {
    for (const bookingStatus of ["trip-completed", "completed", "cancelled", "no-show", "pending"]) {
      expect(isLiveTrip(mapApiBooking(booking({ bookingStatus })))).toBe(false);
    }
    expect(isLiveTrip(mapApiBooking(booking({ bookingStatus: "confirmed", driverId: null })))).toBe(false);
  });

  it("the page loads GET /booking/live, not the Pending Review queue (GET /booking via useTrips)", () => {
    const page = readFileSync(resolve(__dirname, "../LiveTripsPage.tsx"), "utf8");
    const api = readFileSync(resolve(__dirname, "../api/liveTripsApi.ts"), "utf8");
    expect(page).not.toMatch(/useTrips\b/);
    expect(page).toMatch(/useGetLiveTripsQuery/);
    expect(api).toMatch(/url: "\/booking\/live"/);
  });
});

describe("Live Trips: driver location", () => {
  const drivers: any[] = [
    { driverId: "d-live", name: "A", onDuty: true, trip: null, location: { lat: 1, lng: 2, at: "2026-12-22T15:00:00Z", ageSeconds: 5, live: true } },
    { driverId: "d-old", name: "B", onDuty: true, trip: null, location: { lat: 1, lng: 2, at: "2026-12-22T14:00:00Z", ageSeconds: 3600, live: false } },
    { driverId: "d-none", name: "C", onDuty: false, trip: null, location: null },
  ];
  it("no GPS = 'No location' (never a made-up position)", () => {
    expect(driverLocationState("d-none", drivers)).toEqual({ kind: "none", label: "No location" });
    expect(driverLocationState("not-in-list", drivers).kind).toBe("none");
    expect(driverLocationState(undefined, drivers).kind).toBe("none");
    expect(driverLocationState("d-none", undefined).kind).toBe("none");
  });
  it("live and last-known fixes are labelled as such", () => {
    expect(driverLocationState("d-live", drivers).kind).toBe("live");
    expect(driverLocationState("d-old", drivers)).toMatchObject({ kind: "last_known" });
    expect(driverLocationState("d-old", drivers).label).toMatch(/^Last known /);
  });
});

describe("Live Trips: no fake data (QA round 5 #2)", () => {
  it("activity log comes from the trip's real events, oldest first; none = empty", () => {
    expect(liveActivityRows(undefined)).toEqual([]);
    expect(liveActivityRows([])).toEqual([]);
    const rows = liveActivityRows([
      { _id: "2", type: "driver_arrived", occurredAt: "2026-12-22T15:10:00Z" } as any,
      { _id: "1", type: "on_the_way_to_pickup", occurredAt: "2026-12-22T15:00:00Z" } as any,
    ]);
    expect(rows.map((r) => r.id)).toEqual(["1", "2"]);
    expect(rows[0].event).toBe("On the way to pick up");
  });

  it("missing values show '-'", () => {
    expect(orDash("")).toBe("-");
    expect(orDash(undefined)).toBe("-");
    expect(orDash("10:00 AM")).toBe("10:00 AM");
  });

  it("no hard-coded times, phone numbers, names or activity in Live Trips code", () => {
    const root = resolve(__dirname, "..");
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const name of readdirSync(dir)) {
        const p = join(dir, name);
        if (statSync(p).isDirectory()) {
          if (name !== "__tests__") walk(p);
        } else if (/\.tsx?$/.test(name)) files.push(p);
      }
    };
    walk(root);
    const banned = [
      /"0?\d:\d\d [AP]M"/, // "09:45 AM", "08:30 AM", "10:15 AM"
      /555-\d{4}/, // (804) 555-0142
      /@example\.com/,
      /RID-2024/,
      /LOGISS-2847/,
      /Rider Picked Up|Passenger Loaded|At Pharmacy Stop|Arrived at CVS Stop/,
      /General Program/,
      /\|\| "Ambulatory"/,
      /\|\| 4\.9/,
    ];
    const hits = files.flatMap((f) => {
      const src = readFileSync(f, "utf8");
      return banned.filter((re) => re.test(src)).map((re) => `${f}: ${re}`);
    });
    expect(hits).toEqual([]);
  });
});
