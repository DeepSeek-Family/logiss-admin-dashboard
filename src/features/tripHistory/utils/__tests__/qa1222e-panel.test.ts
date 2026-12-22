import { describe, expect, it } from "vitest";
import { mapApiBooking, mapPatchToApiPayload } from "@/features/bookings/utils/helpers";
import {
  bookingFromByIdResponse,
  changedOnlyPatch,
  editDetailsPatch,
  needsCancelDialog,
  tripPanelDriver,
} from "../tripPanel";

const BOOKING = "64b7f0c2a1b2c3d4e5f6b001";
const RIDER = "64b7f0c2a1b2c3d4e5f60001";
const DRIVER = "64b7f0c2a1b2c3d4e5f60003";
const MOBILITY = "64b7f0c2a1b2c3d4e5f6d001";
const OTHER_MOBILITY = "64b7f0c2a1b2c3d4e5f6d002";

/** GET /booking/:id for staff after the fix (rider, mobility, driver populated). */
const byIdBooking = (over: Record<string, unknown> = {}) =>
  ({
    _id: BOOKING,
    tripNumber: "LOGISS-DBAA78",
    userId: { _id: RIDER, firstName: "Ann", lastName: "Lee", contact: "+18045550100", email: "ann@example.com" },
    driverId: { _id: DRIVER, firstName: "Rakib", lastName: "Tester 2", contact: "+18045550199", driverRating: 4.6 },
    mobilityRequirements: { _id: MOBILITY, name: "Wheelchair", price: 0 },
    bookingStatus: "completed",
    isApproved: "approved",
    serviceDate: "2026-12-20",
    pickupTime: "10:00 AM",
    appointmentTime: "11:00 AM",
    tripReason: "Dialysis",
    passengerSeats: 1,
    tripNote: "Ring the bell",
    pickupLocation: [-77.5, 37.4],
    dropOffLocation: [-77.4, 37.5],
    ...over,
  }) as any;

/** The form TripDetailsModal builds from a mapped trip (buildForm). */
const formOf = (trip: any) => ({
  scheduledDate: trip.serviceDate,
  scheduledTimeOfDay: "10:00",
  requestedPickup: "10:00",
  appointmentTime: "11:00",
  returnTime: "",
  type: "one-way",
  reason: trip.tripReason || "",
  source: trip.programContext || "",
  pickup: trip.pickup,
  stops: [] as string[],
  dropoff: trip.dropoff,
  phone: trip.rider?.phone || "",
  age: "",
  mobility: trip.mobility,
  mobilityId: trip.mobilityId || "",
  passengers: trip.passengerSeats ?? 1,
  escort: "",
  notes: trip.tripNote || "",
  privateNotes: "",
});

describe("QA round 6 #1: trip opened from a notification (GET /booking/:id)", () => {
  it("maps rider, phone, mobility and driver like the lists do", () => {
    const trip = mapApiBooking(byIdBooking());
    expect(trip.rider.name).toBe("Ann Lee");
    expect(trip.rider.phone).toBe("+18045550100");
    expect(trip.rider.email).toBe("ann@example.com");
    expect(trip.mobility).toBe("Wheelchair");
    expect(trip.driverName).toBe("Rakib Tester 2");
    expect(trip.driverPhone).toBe("+18045550199");
    expect(trip.driverRating).toBe(4.6);
  });

  it("shows the trip's own driver when the drivers list is not loaded (closed or open trip)", () => {
    for (const bookingStatus of ["completed", "assigned"]) {
      const trip = mapApiBooking(byIdBooking({ bookingStatus }));
      const d = tripPanelDriver(trip, [], String(trip.driverId))!;
      expect(d).toMatchObject({ id: DRIVER, name: "Rakib Tester 2", initials: "RT", phone: "+18045550199", rating: 4.6 });
    }
  });

  it("prefers the drivers list entry, and shows nothing for another id or no driver", () => {
    const trip = mapApiBooking(byIdBooking());
    const listed = { id: DRIVER, name: "Rakib T2 (list)", initials: "RT", onDuty: true };
    expect(tripPanelDriver(trip, [listed], DRIVER)).toBe(listed);
    expect(tripPanelDriver(trip, [], "64b7f0c2a1b2c3d4e5f60009")).toBeUndefined();
    expect(tripPanelDriver(mapApiBooking(byIdBooking({ driverId: null })), [], "")).toBeUndefined();
  });

  it("a not-found / out-of-scope answer ([]) opens nothing", () => {
    expect(bookingFromByIdResponse([])).toBeNull();
    expect(bookingFromByIdResponse(undefined)).toBeNull();
    expect(bookingFromByIdResponse({} as any)).toBeNull();
    expect(bookingFromByIdResponse(byIdBooking())?._id).toBe(BOOKING);
  });
});

describe("QA round 6 #1: Edit > Save sends only what staff changed", () => {
  // Worst case: the by-id answer without rider / mobility / driver (the old
  // bug), so the panel shows "Rider", no phone, mobility Unknown.
  const emptyTrip = mapApiBooking(
    byIdBooking({ userId: RIDER, mobilityRequirements: MOBILITY, driverId: null }),
  );

  it("saving without changes sends nothing", () => {
    const saved = formOf(emptyTrip);
    expect(changedOnlyPatch(editDetailsPatch({ ...saved }, emptyTrip), editDetailsPatch(saved, emptyTrip))).toEqual({});
  });

  it("changing only the note never sends rider, phone, mobility or driver", () => {
    const saved = formOf(emptyTrip);
    const patch = changedOnlyPatch(
      editDetailsPatch({ ...saved, notes: "Gate code 12" }, emptyTrip),
      editDetailsPatch(saved, emptyTrip),
    );
    expect(patch).toEqual({ notes: "Gate code 12", tripNote: "Gate code 12" });
    const payload = mapPatchToApiPayload(patch);
    expect(payload).toEqual({ tripNote: "Gate code 12" });
    for (const k of ["mobilityRequirements", "driverId", "userId", "passengerSeats", "tripReason", "pickupTime"]) {
      expect(payload).not.toHaveProperty(k);
    }
  });

  it("a changed pickup time is sent with its pair, nothing else", () => {
    const trip = mapApiBooking(byIdBooking());
    const saved = formOf(trip);
    const patch = changedOnlyPatch(
      editDetailsPatch({ ...saved, scheduledTimeOfDay: "10:30", requestedPickup: "10:30" }, trip),
      editDetailsPatch(saved, trip),
    );
    expect(Object.keys(patch).sort()).toEqual(["pickupTime", "requestedPickup", "scheduledTime"]);
    expect(mapPatchToApiPayload(patch)).toMatchObject({ pickupTime: "10:30 AM", serviceDate: "2026-12-20" });
  });

  it("a mobility picked by staff is sent", () => {
    const saved = formOf(emptyTrip);
    const patch = changedOnlyPatch(
      editDetailsPatch({ ...saved, mobility: "Stretcher", mobilityId: OTHER_MOBILITY }, emptyTrip),
      editDetailsPatch(saved, emptyTrip),
    );
    expect(mapPatchToApiPayload(patch)).toEqual({ mobilityRequirements: OTHER_MOBILITY });
  });
});

describe("QA round 6 #7: Trip History status dropdown Cancel opens the cancel dialog", () => {
  it("Cancelled from the dropdown opens the dialog; the dialog's own confirm does not", () => {
    expect(needsCancelDialog({ status: "cancelled" })).toBe(true);
    expect(needsCancelDialog({ bookingStatus: "cancelled" })).toBe(true);
    expect(needsCancelDialog({ status: "cancelled", cancelReason: "Rider Request" }, true)).toBe(false);
  });

  it("other statuses keep their own confirm (no-show asks its reason there)", () => {
    for (const status of ["no_show", "completed", "pending_review", "assigned"]) {
      expect(needsCancelDialog({ status })).toBe(false);
    }
    expect(needsCancelDialog({ driverId: DRIVER })).toBe(false);
  });
});
