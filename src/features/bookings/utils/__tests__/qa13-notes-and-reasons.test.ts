import { describe, expect, it } from "vitest";
import { assignReasonConfirm, isAssignReasonRefusal } from "../assignWarnings";
import { mapPatchToApiPayload } from "../helpers";

describe("QA 24 Dec 2026", () => {
  it("the note of Complete manually is sent", () => {
    expect(mapPatchToApiPayload({ status: "completed", note: " Rider was driven " })).toMatchObject({
      bookingStatus: "completed",
      note: "Rider was driven",
    });
  });

  it("a time change refused for a conflict asks for the reason", () => {
    const err = { status: 409, data: { message: "D already has a trip. Enter a reason to save anyway." } };
    expect(isAssignReasonRefusal(err)).toBe(true);
    expect(isAssignReasonRefusal({ status: 409, data: { message: "Reload it and try again." } })).toBe(false);
    expect(assignReasonConfirm("m", true)).toMatchObject({ confirmText: "Save Anyway", reasonRequired: true });
    expect(assignReasonConfirm("m")).toMatchObject({ confirmText: "Assign Anyway" });
  });
});
