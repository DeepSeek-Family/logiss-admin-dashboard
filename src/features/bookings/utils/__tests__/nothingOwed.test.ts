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

describe("audit trail: an entry keeps its meaning (QA round 7 P2b)", () => {
  const oldEntry = {
    at: "2026-12-22T10:00:00Z",
    action: "payment",
    summary: "Payment: pending → paid",
    changes: [{ field: "paymentStatus", from: "pending", to: "paid" }],
  };
  const serverEntry = {
    at: "2026-12-23T10:00:00Z",
    action: "status:cancelled",
    summary: "Status: Assigned → Cancelled",
    changes: [
      { field: "bookingStatus", from: "assigned", to: "cancelled" },
      { field: "paymentStatus", from: "pending", to: "nothing owed" },
    ],
  };
  const trip = (copay: number, paymentStatus: string, auditTrail: unknown[]) =>
    mapApiBooking({
      _id: "a".repeat(24),
      paymentStatus,
      passengerCoPay: copay,
      bookingStatus: "cancelled",
      auditTrail,
    } as any) as any;

  it("a stored \"nothing owed\" stays nothing owed after the trip's fare changes", () => {
    const before = trip(0, "paid", [serverEntry]);
    const after = trip(10, "pending", [serverEntry]);
    expect(auditChangeLines(before.auditTrail[0].changes)).toContain("Payment: pending → nothing owed");
    expect(auditChangeLines(after.auditTrail[0].changes)).toContain("Payment: pending → nothing owed");
  });

  it("an old entry is never re-read from the trip's current co-pay", () => {
    const zeroNow = trip(0, "paid", [oldEntry]);
    const tenNow = trip(10, "pending", [oldEntry]);
    expect(zeroNow.auditTrail[0].summary).toBe("Payment: pending → paid");
    expect(tenNow.auditTrail[0].summary).toBe("Payment: pending → paid");
    expect(zeroNow.paymentLabel).toBe("Nothing Owed"); // the trip itself still reads right
  });

  it("an old entry that records its own $0 co-pay reads nothing owed", () => {
    const [row] = mapAuditTrail([
      {
        ...oldEntry,
        changes: [...oldEntry.changes, { field: "passengerCoPay", from: 10, to: 0 }],
      },
    ])!;
    expect(row.summary).toBe("Payment: pending → nothing owed");
    expect(auditChangeLines(row.changes)).toEqual([
      "Payment: pending → nothing owed",
      "Copay: $10.00 → $0.00",
    ]);
  });

  it("a co-pay that was collected keeps paid", () => {
    const [row] = mapAuditTrail([
      { ...oldEntry, changes: [...oldEntry.changes, { field: "passengerCoPay", from: 0, to: 12 }] },
    ])!;
    expect(row.summary).toBe("Payment: pending → paid");
  });
});

describe("audit trail: fare lines (QA round 7 P2a)", () => {
  it("copay, payer charge and total read old -> new in dollars", () => {
    expect(
      auditChangeLines([
        { field: "passengerCoPay", from: 0, to: 10 },
        { field: "organizationContribution", from: 0, to: 37.38 },
        { field: "totalPrice", from: 0, to: 47.38 },
      ]),
    ).toEqual(["Copay: $0.00 → $10.00", "Payer charge: $0.00 → $37.38", "Total: $0.00 → $47.38"]);
  });
});
