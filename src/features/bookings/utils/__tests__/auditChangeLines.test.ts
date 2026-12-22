import { describe, expect, it } from "vitest";
import { auditChangeLines } from "../helpers";

describe("auditChangeLines (QA 12/22 F)", () => {
  it("hides a line whose before and after read the same", () => {
    expect(auditChangeLines([{ field: "tripNote", from: undefined, to: "" }])).toEqual([]);
    expect(auditChangeLines([{ field: "tripNote", from: null, to: null }])).toEqual([]);
  });
  it("keeps real changes, including clearing a note", () => {
    expect(auditChangeLines([{ field: "tripNote", from: "Wheelchair", to: "" }])).toEqual([
      "Trip note: Wheelchair → —",
    ]);
    expect(auditChangeLines([{ field: "pickupTime", from: "09:00 AM", to: "08:45 AM" }])).toHaveLength(1);
  });
});
