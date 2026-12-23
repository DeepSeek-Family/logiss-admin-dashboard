// QA 23 Dec retest: "Complete manually" on no-show trips (P1), closed-trip
// inline editors in the Trip History table (VERIFY), and the Bookings edit
// form's driver list for Pending Review trips (P3).
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mapApiBooking, mapPatchToApiPayload } from "@/features/bookings/utils/helpers";
import {
  bookingsNeedDriverList,
  canOfferManualComplete,
} from "@/features/bookings/utils/tripActions";
import { closedInlineLock } from "../closedTrip";

const api = (extra: Record<string, unknown>) =>
  mapApiBooking({
    _id: "64b7f0c2a1b2c3d4e5f29ba4",
    bookingStatus: "no-show",
    isApproved: "approved",
    serviceDate: "2026-12-16",
    driverId: { _id: "d1", firstName: "A", lastName: "B" },
    userId: { _id: "u1", firstName: "R", lastName: "S" },
    ...extra,
  } as any);

describe("P1: Complete manually", () => {
  it("is offered on a no-show trip as the Trip History page has it (status 'no-show')", () => {
    const trip = api({});
    expect(trip.status).toBe("no-show");
    expect(canOfferManualComplete(trip)).toBe(true);
    expect(canOfferManualComplete({ status: "no-show" })).toBe(true);
    expect(canOfferManualComplete({ status: "no_show" })).toBe(true);
  });

  it("is offered on a cancelled trip", () => {
    expect(canOfferManualComplete(api({ bookingStatus: "cancelled" }))).toBe(true);
  });

  it("is hidden on declined and completed trips", () => {
    expect(canOfferManualComplete(api({ bookingStatus: "cancelled", isApproved: "rejected" }))).toBe(false);
    expect(canOfferManualComplete(api({ bookingStatus: "no-show", isApproved: "rejected" }))).toBe(false);
    expect(canOfferManualComplete(api({ bookingStatus: "completed" }))).toBe(false);
    expect(canOfferManualComplete(api({ bookingStatus: "trip-completed" }))).toBe(false);
    expect(canOfferManualComplete(api({ bookingStatus: "assigned" }))).toBe(false);
  });

  it("sends bookingStatus completed (what the server accepts for cancelled / no-show)", () => {
    expect(mapPatchToApiPayload({ status: "completed", priorStatus: "no-show" }).bookingStatus).toBe("completed");
  });
});

describe("VERIFY: Trip History inline editors on a closed trip", () => {
  it("are locked on completed, cancelled, no-show and declined trips, with the trip number", () => {
    for (const extra of [
      { bookingStatus: "completed" },
      { bookingStatus: "cancelled" },
      { bookingStatus: "no-show" },
      { bookingStatus: "pending", isApproved: "rejected" },
    ]) {
      expect(closedInlineLock(api(extra), "#LOGISS-F29BA4")).toMatch(/^#LOGISS-F29BA4 is closed\./);
    }
  });

  it("stay open on open trips", () => {
    for (const bookingStatus of ["pending", "confirmed", "assigned", "in-progress", "trip-started", "trip-completed"]) {
      expect(closedInlineLock(api({ bookingStatus }), "#LOGISS-F29BA4")).toBeNull();
    }
  });

  const src = readFileSync(resolve(__dirname, "../../components/TripArchiveTab.tsx"), "utf8");
  it("times, status and driver use the lock; the two notes do not", () => {
    for (const label of [
      "Pickup time for",
      "Appointment time for",
      "Driver arrived time for",
      "Driver pickup time for",
      "Driver drop-off time for",
    ]) {
      const at = src.indexOf(`ariaLabel={\`${label}`);
      expect(at).toBeGreaterThan(0);
      expect(src.slice(at, at + 200)).toContain("disabled={inlineLockOf(trip) != null}");
    }
    const status = src.indexOf("aria-label={`Status for");
    expect(src.slice(status, status + 200)).toContain("disabled={inlineLockOf(trip) != null}");
    const driver = src.indexOf("<DriverAssignSelect");
    expect(src.slice(driver, driver + 600)).toContain("inlineLockOf(trip) != null ||");
    for (const note of ["onCommit={(notes)", "onCommit={(privateNotes)"]) {
      const at = src.indexOf(note);
      expect(at).toBeGreaterThan(0);
      expect(src.slice(at - 300, at)).not.toContain("inlineLockOf");
    }
  });
});

describe("P3: Bookings edit form driver list", () => {
  it("loads the drivers while a trip is open in Edit, on the Pending Review tab too", () => {
    expect(bookingsNeedDriverList({ activeTab: "pending", editTripId: "b1" })).toBe(true);
    expect(bookingsNeedDriverList({ activeTab: "pending", linkedBookingId: "b1" })).toBe(true);
    expect(bookingsNeedDriverList({ activeTab: "confirmed" })).toBe(true);
    // Unchanged: the Pending Review list itself does not load them.
    expect(bookingsNeedDriverList({ activeTab: "pending" })).toBe(false);
  });

  it("BookingsPage skips the drivers query only when no list needs them", () => {
    const page = readFileSync(resolve(__dirname, "../../../bookings/BookingsPage.tsx"), "utf8");
    expect(page).toMatch(/bookingsNeedDriverList\(\{\s*activeTab,\s*linkedBookingId: linkedBookingParam,\s*editTripId,\s*\}\)/);
    expect(page).toContain("{ skip: !needDriverList }");
  });
});
