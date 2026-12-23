// Client decision 23 Dec 2026: closed trips: dispatchers edit notes only,
// administrators correct other fields with a mandatory reason.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mapPatchToApiPayload } from "@/features/bookings/utils/helpers";
import {
  closedTripEditMode,
  closedTripPatch,
  correctionReasonMissing,
  isClosedTrip,
  touchesMoreThanNotes,
} from "../closedTrip";
import { changedOnlyPatch, editDetailsPatch, type EditDetailsPatchForm } from "../tripPanel";

const form = (over: Partial<EditDetailsPatchForm> = {}): EditDetailsPatchForm => ({
  scheduledDate: "2026-12-20",
  scheduledTimeOfDay: "09:00",
  requestedPickup: "09:00",
  appointmentTime: "10:00",
  returnTime: "",
  type: "one-way",
  reason: "Medical",
  source: "",
  pickup: "1 Main St",
  stops: [],
  dropoff: "2 Oak Ave",
  phone: "555",
  age: "",
  mobility: "Ambulatory",
  mobilityId: "",
  passengers: 1,
  escort: "",
  notes: "old",
  privateNotes: "",
  ...over,
});
const trip = { status: "completed", rawStatus: "completed" };
const diff = (next: EditDetailsPatchForm) =>
  changedOnlyPatch(editDetailsPatch(next, trip), editDetailsPatch(form(), trip));

describe("isClosedTrip", () => {
  it.each([
    [{ rawStatus: "completed" }, true],
    [{ rawStatus: "cancelled" }, true],
    [{ rawStatus: "no-show" }, true],
    [{ status: "no_show" }, true],
    [{ rawStatus: "pending", isApproved: "rejected" }, true],
    [{ status: "declined" }, true],
    [{ rawStatus: "trip-completed", status: "completed" }, false],
    [{ rawStatus: "assigned" }, false],
    [{ status: "pending_review" }, false],
    [null, false],
  ])("%j -> %s", (t, closed) => {
    expect(isClosedTrip(t as any)).toBe(closed);
  });
});

describe("closedTripEditMode (role mapping)", () => {
  it("open trips are not limited for anyone", () => {
    expect(closedTripEditMode({ rawStatus: "assigned" }, "DISPATCHER")).toBe("open");
    expect(closedTripEditMode({ rawStatus: "assigned" }, "SUPER_ADMIN")).toBe("open");
  });
  it("closed: dispatcher = notes only, super admin = correction", () => {
    expect(closedTripEditMode(trip, "DISPATCHER")).toBe("notes");
    expect(closedTripEditMode(trip, "")).toBe("notes");
    expect(closedTripEditMode(trip, "super_admin")).toBe("correction");
  });
});

describe("closedTripPatch", () => {
  it("dispatcher: only the notes are sent", () => {
    const patch = diff(form({ notes: "Gate 4", passengers: 2 }));
    const { patch: out, reasonMissing } = closedTripPatch(patch, "notes", "");
    expect(reasonMissing).toBe(false);
    expect(out).toEqual({ notes: "Gate 4", tripNote: "Gate 4" });
    expect(mapPatchToApiPayload(out)).toEqual({ tripNote: "Gate 4" });
  });

  it("admin: notes only need no reason", () => {
    const patch = diff(form({ privateNotes: "called" }));
    expect(touchesMoreThanNotes(Object.keys(patch))).toBe(false);
    const { patch: out, reasonMissing } = closedTripPatch(patch, "correction", "");
    expect(reasonMissing).toBe(false);
    expect(out.correctionReason).toBeUndefined();
  });

  it("admin: another field needs a reason (>= 5 characters)", () => {
    const patch = diff(form({ passengers: 2 }));
    expect(closedTripPatch(patch, "correction", "").reasonMissing).toBe(true);
    expect(closedTripPatch(patch, "correction", " abc ").reasonMissing).toBe(true);
    expect(correctionReasonMissing("correction", Object.keys(patch), "abcd")).toBe(true);
    expect(correctionReasonMissing("correction", Object.keys(patch), "Billing fix")).toBe(false);
    expect(correctionReasonMissing("notes", Object.keys(patch), "")).toBe(false);
    expect(correctionReasonMissing("correction", ["driverId"], "")).toBe(true);
  });

  it("admin: the reason is sent as correctionReason", () => {
    const patch = diff(form({ passengers: 2 }));
    const { patch: out, reasonMissing } = closedTripPatch(patch, "correction", "  Billing fix ");
    expect(reasonMissing).toBe(false);
    const api = mapPatchToApiPayload(out);
    expect(api).toEqual({ passengerSeats: 2, correctionReason: "Billing fix" });
  });

  it("open trip: patch unchanged", () => {
    const patch = diff(form({ passengers: 2 }));
    expect(closedTripPatch(patch, "open", "").patch).toBe(patch);
  });
});

describe("Trip panel wiring", () => {
  const modal = readFileSync(resolve(__dirname, "../../components/TripDetailsModal.tsx"), "utf8");
  it("Cancel Trip is hidden on every closed trip (no-show included)", () => {
    expect(modal).toContain("{!isClosedTrip(trip) && (");
    expect(modal).not.toContain('trip.status !== "cancelled" && trip.status !== "completed"');
  });
  it("Save waits for the reason; Complete manually is kept", () => {
    expect(modal).toContain("disabled={needsCorrectionReason}");
    expect(modal).toContain("canOfferManualComplete(trip)");
  });
});
