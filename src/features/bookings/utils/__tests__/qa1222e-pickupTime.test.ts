import { describe, expect, it } from "vitest";
import { createPickupTimeTracker, pickupAfterSuggestion } from "../pickupTime";

// QA round 6 #3: addresses + appointment set, pickup typed straight away; the
// suggestion request was already in flight and replaced 2:55 with 2:47.
describe("a typed pickup time is never replaced by a suggestion", () => {
  /** Mirrors BookingForm: request sent, user types, suggestion arrives. */
  const simulate = (typed: string, suggested: string) => {
    const tracker = createPickupTimeTracker();
    let requestedPickup = "";
    // 1. suggestion request sent (user has not typed yet)
    const arrive = () => {
      requestedPickup = pickupAfterSuggestion(requestedPickup, suggested, tracker.isManual());
    };
    // 2. user types while the request is in flight
    tracker.typed(typed, undefined);
    requestedPickup = typed;
    // 3. suggestion arrives
    arrive();
    return requestedPickup;
  };

  it("2:55 stays 2:55 when 2:47 arrives later", () => {
    expect(simulate("14:55", "14:47")).toBe("14:55");
  });
  it("4:00 stays 4:00 when 4:02 arrives later", () => {
    expect(simulate("16:00", "16:02")).toBe("16:00");
  });
  it("an empty field still gets the suggestion", () => {
    expect(pickupAfterSuggestion("", "14:47", false)).toBe("14:47");
    const t = createPickupTimeTracker();
    expect(t.typed("", "14:47")).toBe(false);
    expect(pickupAfterSuggestion("", "14:47", t.isManual())).toBe("14:47");
  });
  it("a suggested (not typed) time follows a new suggestion", () => {
    expect(pickupAfterSuggestion("14:47", "14:50", false)).toBe("14:50");
  });
  it("typing exactly the suggestion, or 'Use suggested', follows suggestions again", () => {
    const t = createPickupTimeTracker();
    expect(t.typed("14:47", "14:47")).toBe(false);
    t.typed("14:55", "14:47");
    expect(t.isManual()).toBe(true);
    t.followSuggestion();
    expect(pickupAfterSuggestion("14:55", "14:47", t.isManual())).toBe("14:47");
  });
});
