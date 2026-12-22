import { describe, expect, it } from "vitest";
import { mergeAssignWarnings } from "../assignWarnings";
import {
  cancelDialogPatch,
  cancelDialogTitle,
  panelDriverId,
  driverAssignPatch,
  mapApiBooking,
  mapPatchToApiPayload,
  tripVehicleDisplay,
  tripVehicleLine,
  tripVehicleStatusLabel,
} from "../helpers";

describe("bug 5: mergeAssignWarnings", () => {
  it("shows one off-duty line when client and server both warn", () => {
    expect(
      mergeAssignWarnings(
        ["Rakib Tester 8 is off duty — assigned anyway"],
        ["Rakib Tester 8 is off duty."],
      ),
    ).toEqual(["Rakib Tester 8 is off duty."]);
  });

  it("covers the panel's shorter client text too", () => {
    expect(mergeAssignWarnings(["Rakib Tester 8 is off duty"], ["Rakib Tester 8 is off duty."])).toEqual([
      "Rakib Tester 8 is off duty.",
    ]);
  });

  it("keeps client warnings when the server sent none", () => {
    expect(mergeAssignWarnings(["X is off duty — assigned anyway"], [])).toEqual([
      "X is off duty — assigned anyway",
    ]);
    expect(mergeAssignWarnings(["X is off duty — assigned anyway"], undefined)).toEqual([
      "X is off duty — assigned anyway",
    ]);
  });

  it("dedupes the overlap warning, keeps a client-only topic (vehicle fit)", () => {
    expect(
      mergeAssignWarnings(
        [
          "X has an overlapping trip — force-assigned",
          "X's vehicle may not fit a Wheelchair rider — assigned anyway",
        ],
        ["X already has trip #ABC123 at 9:00 AM, less than an hour from this pickup."],
      ),
    ).toEqual([
      "X's vehicle may not fit a Wheelchair rider — assigned anyway",
      "X already has trip #ABC123 at 9:00 AM, less than an hour from this pickup.",
    ]);
  });

  it("does not drop a client off-duty line for an unrelated server warning", () => {
    expect(
      mergeAssignWarnings(["X is off duty — assigned anyway"], ["X's license expires on 12/25/2026."]),
    ).toEqual(["X is off duty — assigned anyway", "X's license expires on 12/25/2026."]);
  });

  it("ignores blanks and non-strings", () => {
    expect(mergeAssignWarnings(["", 3, "a"], [null, " ", "b"])).toEqual(["a", "b"]);
  });
});

describe("bug 3: driverAssignPatch (panel = table)", () => {
  it("assigning on a Confirmed trip sets status assigned, like the table", () => {
    const table = driverAssignPatch("d1");
    const panel = driverAssignPatch("d1", "confirmed");
    expect(panel).toEqual(table);
    expect(panel).toEqual({ driverId: "d1", status: "assigned" });
    expect(mapPatchToApiPayload(panel)).toMatchObject({ driverId: "d1", bookingStatus: "assigned" });
  });

  it("reassigning an assigned trip keeps status assigned", () => {
    expect(driverAssignPatch("d2", "assigned")).toEqual({ driverId: "d2", status: "assigned" });
  });

  it("unassign sends only an empty driver (server moves it back to confirmed)", () => {
    expect(driverAssignPatch("", "assigned")).toEqual({ driverId: "" });
    expect(driverAssignPatch(null)).toEqual({ driverId: "" });
    expect(mapPatchToApiPayload(driverAssignPatch(""))).toEqual({ driverId: null });
  });

  it("a trip under way keeps its status on a driver swap", () => {
    expect(driverAssignPatch("d1", "in-progress")).toEqual({ driverId: "d1" });
    expect(driverAssignPatch("d1", "trip-started")).toEqual({ driverId: "d1" });
  });
});

describe("bug 6: vehicle text", () => {
  const driverNoVehicle = { vehicle: undefined };
  it("no driver = Awaiting assignment", () => {
    const v = tripVehicleDisplay({ driverId: undefined, vehicle: null }, null);
    expect(tripVehicleLine(v)).toBe("Awaiting assignment");
  });

  it("driver without a vehicle = No vehicle on file (server null)", () => {
    const v = tripVehicleDisplay({ driverId: "d1", vehicle: null }, driverNoVehicle);
    expect(v.state).toBe("none");
    expect(tripVehicleLine(v, ["label", "type"])).toBe("No vehicle on file");
  });

  it("an empty vehicle object from the server is no vehicle (was a bare ·)", () => {
    const trip = mapApiBooking({
      _id: "64b000000000000000000001",
      bookingStatus: "assigned",
      isApproved: "approved",
      driverId: "d1",
      vehicle: { make: "", model: " ", color: "", plate: null },
    } as never);
    expect(trip.vehicle).toBeNull();
    expect(tripVehicleLine(tripVehicleDisplay(trip, null), ["label", "type", "plate"])).toBe(
      "No vehicle on file",
    );
  });

  it("a driver vehicle with only placeholders is no vehicle", () => {
    const v = tripVehicleDisplay(null, { vehicle: { make: "", model: "", plate: "—", type: "" } });
    expect(tripVehicleLine(v, ["type", "plate"])).toBe("No vehicle on file");
  });

  it("real vehicles read normally", () => {
    const v = tripVehicleDisplay(
      { driverId: "d1", vehicle: { make: "Toyota", model: "Sienna", color: "White", plate: "ABC-123" } },
      { vehicle: { type: "Wheelchair van" } },
    );
    expect(tripVehicleLine(v, ["label", "type"])).toBe("White Toyota Sienna · Wheelchair van");
    expect(tripVehicleLine(v, ["label", "plate"])).toBe("White Toyota Sienna · ABC-123");
    expect(tripVehicleLine(v, ["plate"])).toBe("ABC-123");
  });

  it("missing parts fall back to what the vehicle has, never a bare separator", () => {
    const v = tripVehicleDisplay(null, { vehicle: { make: "", model: "", plate: "XYZ-9", type: "" } });
    expect(tripVehicleLine(v, ["label", "type"])).toBe("XYZ-9");
  });
});

describe("C: tripVehicleStatusLabel", () => {
  it("an assigned trip days away is not 'Staged at pickup'", () => {
    expect(tripVehicleStatusLabel({ status: "assigned", rawStatus: "assigned" }, true)).toBe(
      "Driver assigned",
    );
  });
  it("uses the server statuses", () => {
    expect(tripVehicleStatusLabel({ status: "in-progress" }, true)).toBe("En route to pickup");
    expect(tripVehicleStatusLabel({ status: "confirmed", driverArrivedAt: "2026-12-22 10:00:00" }, true)).toBe(
      "Arrived at pickup",
    );
    expect(tripVehicleStatusLabel({ status: "trip-started" }, true)).toBe("En route to drop-off");
    expect(tripVehicleStatusLabel({ status: "trip-completed" }, true)).toBe("Dropped off");
    expect(tripVehicleStatusLabel({ status: "completed" }, true)).toBe("Trip completed");
    expect(tripVehicleStatusLabel({ status: "confirmed" }, false)).toBe("Awaiting assignment");
    expect(tripVehicleStatusLabel({ status: "confirmed" }, true)).toBe("Driver assigned");
    expect(tripVehicleStatusLabel(null, false)).toBe("");
  });
});

describe("B: cancelDialogTitle", () => {
  it("names the trip", () => {
    expect(cancelDialogTitle(1, "#LOGISS-DB54D5")).toBe("Cancel Booking #LOGISS-DB54D5");
    expect(cancelDialogTitle(1)).toBe("Cancel Booking");
    expect(cancelDialogTitle(3, "#LOGISS-DB54D5")).toBe("Cancel 3 Bookings");
  });
});

describe("bug 4: panelDriverId", () => {
  it("outside the editor shows the saved driver, not the unconfirmed pick", () => {
    expect(panelDriverId(false, "new", "old")).toBe("old");
    expect(panelDriverId(false, "new", undefined)).toBe("");
  });
  it("in the editor shows the pick", () => {
    expect(panelDriverId(true, "new", "old")).toBe("new");
  });
});

describe("A: cancelDialogPatch (trip panel cancel)", () => {
  it("cancel with reason and note", () => {
    const p = cancelDialogPatch("Rider Requested Cancellation", "  called at 9  ");
    expect(p).toEqual({ status: "cancelled", cancelReason: "Rider Requested Cancellation", note: "called at 9" });
    expect(mapPatchToApiPayload(p)).toEqual({
      bookingStatus: "cancelled",
      cancellationReason: "Rider Requested Cancellation",
      note: "called at 9",
    });
  });
  it("no-show goes out as no-show with noShowReason", () => {
    expect(mapPatchToApiPayload(cancelDialogPatch("Rider No-Show"))).toEqual({
      bookingStatus: "no-show",
      noShowReason: "Rider No-Show",
    });
  });
});
