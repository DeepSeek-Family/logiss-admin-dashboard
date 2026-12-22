// QA round 6 #4, #5, #12, #13, #14 (Live Trips / Operations).
// The browser zone is forced to Dhaka (UTC+6) so a time shown in the browser's
// zone instead of Eastern fails here (QA saw 2:37 PM for 3:37 AM EST).
process.env.TZ = "Asia/Dhaka";

import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { formatTime, ratingLabel } from "@/utils/helpers";
import { formatDutyTime } from "@/features/drivers/utils/dutyLogHelpers";
import { mapApiBooking } from "@/features/bookings/utils/helpers";
import { businessNow } from "@/features/bookings/utils/businessTime";
import { driverLocationState, liveActivityRows, liveTripDay } from "../utils/liveTrips";

// 08:37 UTC on Dec 22 = 3:37 AM EST = 2:37 PM in Dhaka.
const AT = "2026-12-22T08:37:00.000Z";

describe("#5 instants are shown in Eastern time, not the browser's zone", () => {
  it("the test really runs in another zone", () => {
    expect(new Date(AT).getHours()).toBe(14);
  });

  it("Live Trips Activity Log", () => {
    const rows = liveActivityRows([
      { _id: "a1", type: "driver_arrived", occurredAt: AT } as any,
    ]);
    expect(rows[0].time).toBe("3:37 AM");
  });

  it("Live Trips 'Last known' driver position time", () => {
    const state = driverLocationState("d1", [
      { driverId: "d1", location: { live: false, at: AT, lat: 0, lng: 0 } } as any,
    ]);
    expect(state.label).toBe("Last known 3:37 AM");
  });

  it("Operations session start (on-duty since)", () => {
    expect(formatDutyTime(AT)).toBe("3:37 AM");
  });

  it("a wall-clock string is never shifted", () => {
    expect(formatTime("9:15 AM")).toBe("9:15 AM");
    expect(formatTime("2:55 PM")).toBe("2:55 PM");
  });

  it("an explicit zone is honoured", () => {
    expect(formatTime(AT, "America/Chicago")).toBe("2:37 AM");
  });
});

describe("#4 an open trip from an earlier day shows its date and Overdue", () => {
  // 03:00 UTC on Dec 23 is still Dec 22 in Eastern (and already Dec 23 9 AM in Dhaka).
  const now = businessNow(new Date("2026-12-23T03:00:00Z"));

  it("today (Eastern) is not overdue and needs no date", () => {
    expect(now.ymd).toBe("2026-12-22");
    expect(liveTripDay("2026-12-22", now)).toEqual({
      dateLabel: "12/22/2026",
      showDate: false,
      overdue: false,
    });
  });

  it("QA trips 5B0CEB (12/09), 76DB26 (12/17), 30D8E3 (12/20) are overdue with their date", () => {
    for (const [ymd, label] of [
      ["2026-12-09", "12/09/2026"],
      ["2026-12-17", "12/17/2026"],
      ["2026-12-20", "12/20/2026"],
    ]) {
      expect(liveTripDay(ymd, now)).toEqual({ dateLabel: label, showDate: true, overdue: true });
    }
  });

  it("a later day (trip still on the road) shows the date, not Overdue", () => {
    expect(liveTripDay("2026-12-23", now)).toEqual({
      dateLabel: "12/23/2026",
      showDate: true,
      overdue: false,
    });
  });

  it("no date: nothing shown", () => {
    expect(liveTripDay(undefined, now)).toEqual({ dateLabel: "", showDate: false, overdue: false });
  });

  it("works on a mapped trip (serviceDate kept as booked)", () => {
    const trip = mapApiBooking({
      _id: "64b00000000000000030d8e3",
      serviceDate: "2026-12-20",
      bookingStatus: "assigned",
      driverId: "64b000000000000000000001",
    } as any);
    expect(liveTripDay(trip.serviceDate, now).overdue).toBe(true);
  });

  it("the page shows the Overdue mark and the date", () => {
    const src = readFileSync(resolve(__dirname, "../LiveTripsPage.tsx"), "utf8");
    expect(src).toContain("<OverdueMark />");
    expect(src).toContain("day.dateLabel");
    expect(src).toContain("selectedDay.overdue");
  });
});

describe("#13 rider drawer email", () => {
  it("the rider's email from GET /booking/live reaches the drawer profile", () => {
    const trip = mapApiBooking({
      _id: "64b00000000000000030d8e3",
      serviceDate: "2026-12-22",
      bookingStatus: "assigned",
      userId: { _id: "u1", firstName: "Ada", lastName: "Rider", email: "ada@example.com" },
    } as any);
    expect(trip.rider.email).toBe("ada@example.com");
  });
});

describe("#14 rating with no value", () => {
  it("shows '-' instead of an empty star", () => {
    for (const v of [undefined, null, "", 0, "abc"]) expect(ratingLabel(v)).toBe("-");
    expect(ratingLabel(4.8)).toBe("★ 4.8");
    expect(ratingLabel(5)).toBe("★ 5.0");
    expect(ratingLabel("4.25")).toBe("★ 4.3");
  });

  it("Trip details Driver Rating and the Live rider drawer use it", () => {
    const modal = readFileSync(
      resolve(__dirname, "../../tripHistory/components/TripDetailsModal.tsx"),
      "utf8",
    );
    expect(modal).toContain("ratingLabel(driver.rating)");
    expect(modal).not.toContain("★ {driver.rating}");
    const drawer = readFileSync(resolve(__dirname, "../components/LiveTripRiderProfile.tsx"), "utf8");
    expect(drawer).toContain("ratingLabel(profile.rating)");
  });
});

describe("#12 focus mode map draws the trip once the map exists", () => {
  it("trip pins/route effect re-runs when the map becomes ready", () => {
    const src = readFileSync(resolve(__dirname, "../components/TripMap.tsx"), "utf8");
    expect(src).toContain("setMapReady(true)");
    expect(src).toMatch(/\[selectedTrip\?\.id, pickupKey, dropKey, mapReady\]/);
  });
});
