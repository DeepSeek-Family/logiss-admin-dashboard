// QA 23 Dec 2026 round 7 (P0): correcting a closed trip keeps its fare, so the
// edit form must not say the fare is "recalculated on save" there.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { mapPatchToApiPayload } from "@/features/bookings/utils/helpers";
import { fareNoteWhileEditing } from "../closedTrip";

describe("fare note while editing", () => {
  it.each([
    [{ bookingStatus: "cancelled" }],
    [{ bookingStatus: "no-show" }],
    [{ bookingStatus: "completed" }],
    [{ bookingStatus: "pending", isApproved: "rejected" }],
  ])("closed trip %j: no 'recalculated on save'", (trip) => {
    expect(fareNoteWhileEditing(trip)).not.toMatch(/recalculated/i);
    expect(fareNoteWhileEditing(trip)).toMatch(/fare and payment stay as they are/);
  });

  it("open trip keeps the old note", () => {
    expect(fareNoteWhileEditing({ bookingStatus: "assigned" })).toMatch(/recalculated on save/);
  });

  it("the modal uses it", () => {
    const modal = readFileSync(
      resolve(__dirname, "../../components/TripDetailsModal.tsx"),
      "utf8",
    );
    expect(modal).toContain("{fareNoteWhileEditing(trip)}");
    expect(modal).not.toContain("and recalculated on save.\n");
  });

  // Root cause (documented): a pickup-time change also sends the trip's date,
  // which the server treated as a pricing input. The server now ignores it
  // on a closed trip; this pins what the dashboard sends.
  it("a pickup-time change sends serviceDate too", () => {
    const body = mapPatchToApiPayload({ scheduledTime: "2026-12-16T09:30:00", pickupTime: "09:30" });
    expect(body.serviceDate).toBe("2026-12-16");
    expect(body.pickupTime).toBeTruthy();
  });
});
