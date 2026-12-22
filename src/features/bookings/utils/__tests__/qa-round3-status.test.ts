import { describe, expect, it } from "vitest";
import { mapPatchToApiPayload, statusLabel } from "../helpers";
import {
  cancelDialogPayload,
  editDetailsErrorText,
  editDetailsErrors,
  isNoShowStatus,
  requiredFieldError,
  statusChangeConfirm,
  tripActionTitle,
  withStatusReason,
} from "../tripActions";

const REF = "#LOGISS-8680F6";

describe("R3-3: no-show from the status dropdown", () => {
  it("the confirm dialog asks for a required reason only for a no-show", () => {
    const noShow = statusChangeConfirm({ ref: REF, status: "no_show" });
    expect(noShow.reasonLabel).toBe("No-show reason");
    expect(noShow.reasonRequired).toBe(true);
    expect(noShow.variant).toBe("urgent");
    const serverWord = statusChangeConfirm({ ref: REF, status: "no-show", noun: "Trip" });
    expect(serverWord.reasonRequired).toBe(true);
    const other = statusChangeConfirm({ ref: REF, status: "confirmed" });
    expect(other.reasonLabel).toBeUndefined();
    expect(other.reasonRequired).toBe(false);
  });

  it("does not ask again when the patch already carries a reason", () => {
    const d = statusChangeConfirm({ ref: REF, status: "no_show", givenReason: "Rider No-Show" });
    expect(d.reasonLabel).toBeUndefined();
    expect(d.reasonRequired).toBe(false);
  });

  it("sends the typed reason as noShowReason with bookingStatus no-show", () => {
    const body = withStatusReason(mapPatchToApiPayload({ status: "no_show" }), "  Rider not home  ");
    expect(body).toEqual({ bookingStatus: "no-show", noShowReason: "Rider not home" });
  });

  it("keeps the server limit of 500 characters and leaves other statuses alone", () => {
    const long = withStatusReason({ bookingStatus: "no-show" }, "x".repeat(600));
    expect(long.noShowReason).toHaveLength(500);
    expect(withStatusReason({ bookingStatus: "confirmed" }, undefined)).toEqual({
      bookingStatus: "confirmed",
    });
    expect(withStatusReason({ bookingStatus: "cancelled" }, "dup")).toEqual({
      bookingStatus: "cancelled",
      cancellationReason: "dup",
    });
  });
});

describe("R3-4: Rider No-Show in the cancel dialog", () => {
  it("is sent as a no-show, not a cancel", () => {
    expect(cancelDialogPayload({ rawStatus: "assigned" }, "Rider No-Show", " door locked ")).toEqual({
      bookingStatus: "no-show",
      noShowReason: "Rider No-Show",
      note: "door locked",
    });
  });

  it("never marks a no-show as declined, even for a trip awaiting approval", () => {
    const body = cancelDialogPayload({ isApproved: "pending", rawStatus: "pending" }, "Rider No-Show");
    expect(body).toEqual({ bookingStatus: "no-show", noShowReason: "Rider No-Show" });
  });

  it("other reasons stay a cancel / decline with the note", () => {
    expect(cancelDialogPayload({ rawStatus: "assigned" }, "Rider Requested Cancellation", "n")).toEqual({
      bookingStatus: "cancelled",
      cancellationReason: "Rider Requested Cancellation",
      note: "n",
    });
    expect(cancelDialogPayload({ isApproved: "pending" }, "No Driver Available")).toEqual({
      isApproved: "rejected",
      bookingStatus: "cancelled",
      cancellationReason: "No Driver Available",
    });
  });

  it("names the trip in the toast", () => {
    expect(tripActionTitle({ ref: REF, status: "no-show" })).toBe(`${REF} marked as no-show`);
    expect(tripActionTitle({ ref: REF, status: "cancelled" })).toBe(`${REF} cancelled`);
    expect(tripActionTitle({ ref: REF, status: "cancelled", declined: true })).toBe(`${REF} declined`);
  });
});

describe("R3-8: every trip toast names the trip", () => {
  it("assign / unassign / edit / status change", () => {
    expect(tripActionTitle({ ref: REF, status: "assigned", driver: "assigned", statusChanged: true })).toBe(
      `Driver assigned to ${REF}`,
    );
    expect(tripActionTitle({ ref: REF, driver: "unassigned" })).toBe(`Driver unassigned from ${REF}`);
    expect(tripActionTitle({ ref: REF })).toBe(`${REF} updated`);
    expect(tripActionTitle({ ref: REF, status: "in-progress", statusChanged: true })).toBe(
      `${REF} status changed to En Route`,
    );
    expect(tripActionTitle({ ref: REF, status: "completed", statusChanged: true })).toContain(REF);
  });
});

describe("R3-9: status names in dialogs", () => {
  it("shows labels, never raw values", () => {
    expect(statusChangeConfirm({ ref: REF, status: "no_show" }).message).toBe(
      `Change the status of Booking ${REF} to "No Show"?`,
    );
    expect(statusChangeConfirm({ ref: REF, status: "pending_review", noun: "Trip" }).message).toBe(
      `Change the status of Trip ${REF} to "Pending Review"?`,
    );
    for (const raw of [
      "pending_review", "pending", "confirmed", "assigned", "in-progress", "trip-started",
      "trip-completed", "completed", "cancelled", "no-show", "no_show", "en_route", "dispatched",
      "arrived", "in_trip", "picked_up", "dropped_off", "approved", "rejected",
    ]) {
      expect(statusLabel(raw), raw).not.toMatch(/[_-]|^[a-z]/);
    }
    expect(isNoShowStatus("No-Show")).toBe(true);
    expect(isNoShowStatus("cancelled")).toBe(false);
  });
});

describe("R3-5: required fields in Edit Details", () => {
  const saved = {
    scheduledDate: "2026-12-29",
    requestedPickup: "09:20",
    appointmentTime: "10:00",
    reason: "Medical",
    pickup: "9901 Lori Rd",
    dropoff: "6501 Iron Bridge Rd",
  };

  it("a cleared pickup time is an error and nothing is sent", () => {
    const errors = editDetailsErrors({ ...saved, requestedPickup: "" }, saved);
    expect(errors).toEqual({ requestedPickup: "Pickup time is required." });
    expect(editDetailsErrorText(errors)).toBe("Pickup time is required.");
  });

  it("no errors when nothing required is empty", () => {
    expect(editDetailsErrors(saved, saved)).toEqual({});
  });

  it("other saved required fields can't be cleared either", () => {
    const errors = editDetailsErrors(
      { scheduledDate: "", requestedPickup: "09:20", appointmentTime: "", reason: " ", pickup: "", dropoff: "" },
      saved,
    );
    expect(Object.keys(errors).sort()).toEqual(
      ["appointmentTime", "dropoff", "pickup", "reason", "scheduledDate"].sort(),
    );
  });

  it("does not demand what the trip never had; Will Call return may have no time", () => {
    const old = { ...saved, appointmentTime: "", reason: "" };
    expect(editDetailsErrors(old, old)).toEqual({});
    const willCall = { ...saved, requestedPickup: "", appointmentTime: "" };
    expect(editDetailsErrors(willCall, willCall, { pickupOptional: true, appointmentOptional: true })).toEqual({});
  });

  it("an inline edit that empties a required field is refused before the request", () => {
    expect(requiredFieldError({ requestedPickup: "" })).toBe("Pickup time is required.");
    expect(requiredFieldError({ pickupTime: "", requestedPickup: "" })).toBe("Pickup time is required.");
    expect(requiredFieldError({ appointmentTime: "" })).toBe("Appointment time is required.");
    expect(requiredFieldError({ serviceDate: " " })).toBe("Service date is required.");
    expect(requiredFieldError({ requestedPickup: "9:20 AM" })).toBeNull();
    expect(requiredFieldError({ notes: "" })).toBeNull();
    expect(requiredFieldError({ status: "no_show" })).toBeNull();
  });

  it("the request mapper never sends an empty required value", () => {
    const body = mapPatchToApiPayload({ pickupTime: "", appointmentTime: "", tripReason: "", serviceDate: "" });
    expect(body).toEqual({});
  });
});
