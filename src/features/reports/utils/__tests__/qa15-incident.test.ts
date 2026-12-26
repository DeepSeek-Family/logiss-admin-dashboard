import { describe, expect, it } from "vitest";
import { isReportOverdue, reasonExample, reportCategory, tripWhen } from "../helpers";

describe("QA 25 Dec 2026: incident reports", () => {
  it("shows the trip's booked day and pickup time, not a shifted instant", () => {
    expect(tripWhen({ serviceDate: "2026-12-24", pickupTime: "03:30 PM" })).toBe(
      "12/24/2026, pickup 03:30 PM",
    );
    expect(tripWhen({ serviceDate: "2026-12-24" })).toBe("12/24/2026");
  });

  it("the example text fits the person reported", () => {
    expect(reasonExample("driver")).toMatch(/driving/);
    expect(reasonExample("rider")).toMatch(/Rider/);
  });

  it("is overdue only while still pending", () => {
    const at = Date.parse("2026-12-25T12:00:00Z");
    const respondBy = "2026-12-25T11:00:00Z";
    expect(isReportOverdue({ respondBy, reportStatus: "pending" }, at)).toBe(true);
    expect(isReportOverdue({ respondBy, reportStatus: "approved" }, at)).toBe(false);
    expect(isReportOverdue({ reportStatus: "pending" }, at)).toBe(false);
  });

  it("names the category, and older reports keep their label", () => {
    const r = { _id: "1", reportStatus: "pending", createdAt: "" };
    expect(reportCategory({ ...r, documents: "", category: "safety" })).toBe("Safety");
    expect(reportCategory({ ...r, documents: "Late pickup" })).toBe("Late pickup");
    expect(reportCategory({ ...r, documents: "" })).toBe("Uncategorized");
  });
});
