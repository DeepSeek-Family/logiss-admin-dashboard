import { describe, expect, it } from "vitest";
import { auditChangeLines, mapApiBooking, mapAuditTrail, paymentLabelOf } from "../helpers";

// Client 23 Dec 2026 (item 2): a $0 trip reads "Nothing Owed", never "Paid".
describe("paymentLabelOf", () => {
  it("uses the server label when sent", () => {
    expect(paymentLabelOf({ paymentStatus: "paid", paymentLabel: "Nothing Owed" })).toBe("Nothing Owed");
  });
  it("derives it for older responses", () => {
    expect(paymentLabelOf({ paymentStatus: "paid", passengerCopay: 0 })).toBe("Nothing Owed");
    expect(paymentLabelOf({ paymentStatus: "paid", passengerCopay: 12 })).toBe("Paid");
    expect(paymentLabelOf({ paymentStatus: "pending", passengerCopay: 0 })).toBe("Pending");
    expect(paymentLabelOf({})).toBe("");
  });
});

describe("audit trail on a $0 trip", () => {
  const oldEntry = {
    at: "2026-12-22T10:00:00Z",
    action: "payment",
    summary: "Payment: pending → paid",
    changes: [{ field: "paymentStatus", from: "pending", to: "paid" }],
  };
  it("older entries read nothing owed", () => {
    const [row] = mapAuditTrail([oldEntry], { nothingOwed: true })!;
    expect(row.summary).toBe("Payment: pending → nothing owed");
    expect(auditChangeLines(row.changes)).toEqual(["Payment: pending → nothing owed"]);
  });
  it("a collected co-pay keeps paid", () => {
    const [row] = mapAuditTrail([oldEntry])!;
    expect(row.summary).toBe("Payment: pending → paid");
  });
  it("mapApiBooking carries the label and fixes the trail", () => {
    const trip: any = mapApiBooking({
      _id: "a".repeat(24),
      paymentStatus: "paid",
      passengerCoPay: 0,
      bookingStatus: "cancelled",
      auditTrail: [oldEntry],
    } as any);
    expect(trip.paymentLabel).toBe("Nothing Owed");
    expect(trip.auditTrail[0].summary).toBe("Payment: pending → nothing owed");
  });
});
