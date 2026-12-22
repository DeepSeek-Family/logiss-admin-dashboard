import { describe, expect, it } from "vitest";
import { buildQueryParams } from "../bookingQueryParams";

// QA round 6 #2: the Auto-Assign button asked with autoAssign: true, but this
// builder dropped the key, so the server counted every unassigned trip (26).
describe("booking list query params", () => {
  it("sends autoAssign=true with the Auto-Assign count request", () => {
    expect(
      buildQueryParams({ page: 1, limit: 1, unassign: true, autoAssign: true, countyId: "c1" }),
    ).toEqual({ page: 1, limit: 1, unassign: "true", autoAssign: "true", countyId: "c1" });
  });
  it("leaves it out for other lists", () => {
    expect(buildQueryParams({ unassign: true })).toEqual({ unassign: "true" });
    expect(buildQueryParams({ autoAssign: false })).toEqual({});
  });
});
