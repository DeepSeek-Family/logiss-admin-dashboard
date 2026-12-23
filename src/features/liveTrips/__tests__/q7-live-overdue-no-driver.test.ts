// QA 23 Dec retest (P1): LOGISS-29BA43 (12/16, confirmed, no driver) was
// missing from Live Trips "Overdue" until a driver was assigned. Earlier days:
// assigned / confirmed / in-progress are overdue with or without a driver;
// Pending Review trips are not.
process.env.TZ = "Asia/Dhaka";

import { describe, expect, it } from "vitest";
import { mapApiBooking } from "@/features/bookings/utils/helpers";
import { businessNow } from "@/features/bookings/utils/businessTime";
import { isOverdueWithoutDriver, splitLiveTrips } from "../utils/liveTrips";

// 03:00 UTC on Dec 24 = 22:00 on Dec 23 in Virginia (already the 24th in Dhaka).
const NOW = businessNow(new Date("2026-12-24T03:00:00Z"));
const api = (extra: Record<string, unknown>) =>
  mapApiBooking({
    _id: "64b7f0c2a1b2c3d4e5f29ba4",
    bookingStatus: "confirmed",
    isApproved: "approved",
    serviceDate: "2026-12-16",
    driverId: null,
    userId: { _id: "u1", firstName: "R", lastName: "S" },
    ...extra,
  } as any);
const ids = (list: { id: string }[]) => list.map((t) => t.id);

describe("Live Trips Overdue: trips without a driver", () => {
  it("a confirmed trip from 12/16 with no driver is Overdue (29BA43)", () => {
    const b = api({});
    expect(isOverdueWithoutDriver(b, NOW)).toBe(true);
    expect(ids(splitLiveTrips([b], NOW).overdue)).toEqual([b.id]);
  });

  it("assigned and in-progress from an earlier day too", () => {
    for (const bookingStatus of ["assigned", "in-progress"]) {
      expect(ids(splitLiveTrips([api({ bookingStatus })], NOW).overdue)).toHaveLength(1);
    }
  });

  it("a Pending Review trip is never listed", () => {
    for (const extra of [
      { bookingStatus: "pending", isApproved: "pending" },
      { bookingStatus: "confirmed", isApproved: "pending" },
      { bookingStatus: "pending" },
    ]) {
      expect(splitLiveTrips([api(extra)], NOW)).toEqual({ overdue: [], current: [] });
    }
  });

  it("declined and closed trips without a driver are never listed", () => {
    for (const extra of [
      { isApproved: "rejected" },
      { bookingStatus: "cancelled" },
      { bookingStatus: "no-show" },
      { bookingStatus: "completed" },
      { bookingStatus: "trip-completed" },
    ]) {
      expect(splitLiveTrips([api(extra)], NOW)).toEqual({ overdue: [], current: [] });
    }
  });

  it("today's driverless trip stays off Live Trips (Ready to Assign), as before", () => {
    expect(splitLiveTrips([api({ serviceDate: "2026-12-23" })], NOW)).toEqual({ overdue: [], current: [] });
  });
});
