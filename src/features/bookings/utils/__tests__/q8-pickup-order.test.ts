// QA 23 Dec 2026 round 8 (P2): a closed-trip correction on LOGISS-E4A056 was
// saved with pickup 7:35 AM and appointment 6:45 AM. Edits now keep the
// new-booking rule (pickup before the appointment) in the panel and in the
// Bookings / Trip History tables, with one error toast naming the trip.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { pickupOrderError, tripErrorTitle } from "../tripActions";
import { validateServiceScheduleTimes } from "../helpers";
import { changedOnlyPatch, editDetailsPatch, type EditDetailsPatchForm } from "@/features/tripHistory/utils/tripPanel";

const e4a056 = {
  id: "64b7f0c2a1b2c3d4e5e4a056",
  status: "completed",
  pickupTime: "06:00 AM",
  appointmentTime: "06:45 AM",
};

describe("pickupOrderError", () => {
  it("E4A056: pickup alone moved after the saved appointment", () => {
    const msg = pickupOrderError({ requestedPickup: "7:35 AM", pickupTime: "7:35 AM" }, e4a056);
    expect(msg).toBe("Pickup time 7:35 AM must be before the appointment time 6:45 AM.");
    expect(tripErrorTitle("#LOGISS-E4A056", msg!)).toBe(
      "#LOGISS-E4A056: Pickup time 7:35 AM must be before the appointment time 6:45 AM.",
    );
  });

  it("table edit with a 24h value, and appointment moved before pickup", () => {
    expect(pickupOrderError({ requestedPickup: "07:35" }, e4a056)).not.toBeNull();
    expect(pickupOrderError({ appointmentTime: "05:30" }, e4a056)).not.toBeNull();
  });

  it("same rule as a new booking: equal times are refused", () => {
    expect(pickupOrderError({ pickupTime: "6:45 AM" }, e4a056)).not.toBeNull();
    expect(
      validateServiceScheduleTimes({ requestedPickup: "06:45", appointmentTime: "06:45" }).errors,
    ).toContain("Pickup time cannot be at or after appointment time.");
  });

  it("valid edits, unrelated edits and re-sent saved times pass", () => {
    expect(pickupOrderError({ pickupTime: "6:15 AM" }, e4a056)).toBeNull();
    expect(pickupOrderError({ notes: "x" }, e4a056)).toBeNull();
    const old = { ...e4a056, pickupTime: "07:35 AM" };
    expect(pickupOrderError({ pickupTime: "7:35 AM", serviceDate: "2026-12-24" }, old)).toBeNull();
  });

  it("a return leg and a Will Call pickup are not compared", () => {
    expect(pickupOrderError({ pickupTime: "9:00 AM" }, { ...e4a056, legRole: "return" })).toBeNull();
    expect(pickupOrderError({ pickupTime: "WILL CALL" }, e4a056)).toBeNull();
  });

  it("works on the patch the Edit Details panel builds", () => {
    const form = {
      scheduledDate: "2026-12-20",
      scheduledTimeOfDay: "06:00",
      requestedPickup: "06:00",
      appointmentTime: "06:45",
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
      notes: "",
      privateNotes: "",
    } as unknown as EditDetailsPatchForm;
    const edited = { ...form, scheduledTimeOfDay: "07:35", requestedPickup: "07:35" };
    const patch = changedOnlyPatch(editDetailsPatch(edited, e4a056), editDetailsPatch(form, e4a056));
    expect(pickupOrderError(patch, e4a056)).toMatch(/7:35 AM must be before the appointment time 6:45 AM/);
  });
});

describe("every edit path checks it before sending (one toast, trip number)", () => {
  const src = (p: string) => readFileSync(resolve(__dirname, "../../../..", p), "utf8");
  it.each([
    ["features/tripHistory/components/TripDetailsModal.tsx", /pickupOrderError\(patch, trip\)[\s\S]{0,300}tripRef\(trip\)[\s\S]{0,80}return;/],
    ["features/tripHistory/TripHistoryPage.tsx", /pickupOrderError\(patch, existingTrip\)[\s\S]{0,200}tripErrorTitle\(ref, orderError\)[\s\S]{0,40}return;/],
    ["features/bookings/BookingsPage.tsx", /pickupOrderError\(patch, existingTrip\)[\s\S]{0,200}tripErrorTitle\(ref, orderError\)[\s\S]{0,40}return;/],
  ])("%s", (file, pattern) => {
    expect(src(file)).toMatch(pattern);
  });

  it("the panel checks before it leaves edit mode or calls onUpdate", () => {
    const s = src("features/tripHistory/components/TripDetailsModal.tsx");
    const save = s.slice(s.indexOf("const handleSave"));
    expect(save.indexOf("pickupOrderError(")).toBeLessThan(save.indexOf("onUpdate?.("));
    expect(save.indexOf("pickupOrderError(")).toBeLessThan(save.indexOf("setEditMode(false)"));
  });
});
