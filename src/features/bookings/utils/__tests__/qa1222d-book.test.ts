import { describe, expect, it } from "vitest";
import { mapPatchToApiPayload } from "../helpers";
import {
  canOfferAssignDriver,
  driverClearedByPendingReview,
  tripActionTitle,
} from "../tripActions";

const REF = "#LOGISS-8680F6";
const DRIVER = "64b7f0c2a1b2c3d4e5f60003";

describe("QA round 5 #17: no Assign Driver on a closed trip", () => {
  it.each([
    [{ status: "cancelled" }],
    [{ status: "no_show" }],
    [{ status: "no-show" }],
    [{ status: "completed" }],
    [{ status: "trip-completed" }],
    [{ status: "cancelled", isApproved: "rejected" }],
    [{ status: "pending_review", isApproved: "rejected" }],
    [{ status: "unknown", rawStatus: "cancelled" }],
  ])("hidden for %o", (trip) => {
    expect(canOfferAssignDriver(trip)).toBe(false);
  });

  it.each([["confirmed"], ["pending_review"], ["assigned"], ["in-progress"]])(
    "still offered for an open trip (%s)",
    (status) => {
      expect(canOfferAssignDriver({ status, isApproved: "approved" })).toBe(true);
    },
  );
});

describe("QA round 5 #8: back to Pending Review unassigns the driver (one toast)", () => {
  const payload = mapPatchToApiPayload({ status: "pending_review" });

  it("the toast says the driver was unassigned, with the trip number", () => {
    const cleared = driverClearedByPendingReview({
      hadDriver: true,
      payload,
      response: { data: { _id: "x", bookingStatus: "pending", driverId: null } },
    });
    expect(cleared).toBe(true);
    expect(tripActionTitle({ ref: REF, driverCleared: cleared })).toBe(
      "#LOGISS-8680F6 moved to Pending Review — driver unassigned",
    );
  });

  it("no driver before, or the server kept one: the normal status toast", () => {
    expect(
      driverClearedByPendingReview({ hadDriver: false, payload, response: { data: { driverId: null } } }),
    ).toBe(false);
    expect(
      driverClearedByPendingReview({
        hadDriver: true,
        payload,
        response: { data: { driverId: { _id: DRIVER } } },
      }),
    ).toBe(false);
    expect(
      tripActionTitle({ ref: REF, status: "pending", statusChanged: true, driverCleared: false }),
    ).not.toMatch(/driver unassigned/);
  });

  it("other status changes never claim the driver was unassigned", () => {
    expect(
      driverClearedByPendingReview({
        hadDriver: true,
        payload: mapPatchToApiPayload({ status: "en_route" }),
        response: { data: { driverId: null } },
      }),
    ).toBe(false);
    // A response without the saved trip: don't guess.
    expect(driverClearedByPendingReview({ hadDriver: true, payload, response: {} })).toBe(false);
  });
});
