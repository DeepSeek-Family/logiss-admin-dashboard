import { describe, expect, it } from "vitest";
import {
  driverAssignConfirm,
  driverClearedByPendingReview,
  statusChangeConfirm,
  stillOpenLines,
  tripActionTitle,
} from "../tripActions";
import { isVehicleMatch, mapApiBooking, mapPatchToApiPayload } from "../helpers";
import { mergeAssignWarnings } from "../assignWarnings";
import { mapApiPayment } from "@/features/transactions/utils/helpers";
import { estimateTripDurationMinutes } from "@/features/tripHistory/utils/dateTime";
import { findScheduleConflicts } from "@/features/tripHistory/utils/schedule";

// QA interim report, 23 Dec 2026.
const booking = (over: Record<string, unknown> = {}) =>
  mapApiBooking({ _id: "64b7f0c2a1b2c3d4e5970ff7", bookingStatus: "assigned", serviceDate: "2026-12-28", pickupTime: "9:00 AM", ...over } as never);

describe("P0: Assigned -> Confirmed", () => {
  it("sends no arrival, and says the driver is removed", () => {
    expect(mapPatchToApiPayload({ status: "confirmed" })).toEqual({ bookingStatus: "confirmed" });
    expect(mapPatchToApiPayload({ status: "arrived" })).toEqual({ bookingStatus: "confirmed", markArrived: true });
    const c = statusChangeConfirm({ ref: "#LOGISS-970FF7", status: "confirmed", removesDriver: true });
    expect(c.message).toContain("removes its driver and vehicle");
    expect(statusChangeConfirm({ ref: "#X", status: "confirmed" }).title).toBe("Confirm Status Change");
    const cleared = driverClearedByPendingReview({ hadDriver: true, payload: { bookingStatus: "confirmed" }, response: { data: { driverId: null } } });
    expect(cleared).toBe(true);
    expect(tripActionTitle({ ref: "#X", driverCleared: cleared, status: "confirmed" })).toBe("Driver unassigned from #X");
  });
});

describe("assign confirm", () => {
  it("lists conflicts before the save", () => {
    const c = driverAssignConfirm({ ref: "#B", noun: "Booking", driverName: "Hasib", previousDriverName: "Ann", warnings: ["Hasib already has trip #A at 9:00 AM."] });
    expect(c.message).toBe("Change the driver of Booking #B from Ann to Hasib? Check first: Hasib already has trip #A at 9:00 AM.");
    expect(c.confirmText).toBe("Assign Anyway");
    expect(driverAssignConfirm({ ref: "#B", noun: "Trip", driverName: "Hasib", warnings: [] }).confirmText).toBe("Assign Driver");
    expect(driverAssignConfirm({ ref: "#B", noun: "Trip", previousDriverName: "Ann", warnings: [] }).message).toBe("Remove Ann from Trip #B?");
  });
});

describe("run sheet miles and time", () => {
  it("uses the billed miles, then the measured route, never a made-up number", () => {
    expect(booking({ pricingLegs: [{ leg: "one-way", billingMileage: 14.25 }] }).miles).toBe(14.25);
    expect(booking({ calculatedRouteMileage: 13.84 }).miles).toBe(13.84);
    expect(booking().miles).toBeUndefined();
  });
  it("is close to the reported drives and does not overlap trips an hour apart", () => {
    expect(estimateTripDurationMinutes({ miles: 14.25 } as never)).toBe(33);
    expect(estimateTripDurationMinutes({ miles: 28.65 } as never)).toBe(55);
    const at = (id: string, pickupTime: string) => ({ ...booking({ calculatedRouteMileage: 14.25, pickupTime }), id, driverId: "d1" });
    expect(findScheduleConflicts([at("a", "9:00 AM"), at("b", "10:00 AM")] as never[], estimateTripDurationMinutes as never).size).toBe(0);
    expect(findScheduleConflicts([at("a", "9:00 AM"), at("b", "9:00 AM")] as never[], estimateTripDurationMinutes as never).size).toBe(2);
  });
});

describe("cancel dialog", () => {
  it("names the leg and series trips that stay active", () => {
    const lines = stillOpenLines({ linkedLeg: { tripNumber: "LOGISS-855D9E", legRole: "return", serviceDate: "2027-01-01", pickupTime: "2:00 PM" }, seriesOpenCount: 10 });
    expect(lines[0]).toContain("return trip LOGISS-855D9E (2027-01-01, 2:00 PM) stays active");
    expect(lines[1]).toBe("10 other trips of this recurring booking stay active.");
    expect(stillOpenLines(undefined)).toEqual([]);
  });
});

describe("vehicle fit", () => {
  it.each([
    ["Power Wheelchair", "Wheelchair Van", true],
    ["Wheelchair", "wheelchair_van", true],
    ["Wheelchair", "Sedan", false],
    ["Stretcher", "Wheelchair Van", false],
    ["Walker", "Sedan", true],
  ])("%s in %s: %s", (mobility, type, ok) => {
    expect(isVehicleMatch({ vehicle: { type } }, { mobility })).toBe(ok);
  });
  it("is not said twice when the server says it too", () => {
    const w = "Hasib's vehicle may not fit a Wheelchair rider.";
    expect(mergeAssignWarnings([w], [w])).toEqual([w]);
  });
});

describe("failed payment in Transactions", () => {
  it("shows the reason and no transaction number", () => {
    expect(
      mapApiPayment({ _id: "64b7f0c2a1b2c3d4e5970ff7", price: 10, paymentStatus: "failed", txnNumber: "not-charged", failureReason: "the card was declined" } as never),
    ).toMatchObject({ status: "failed", amount: 10, txnNumber: "", failureReason: "the card was declined" });
  });
});
