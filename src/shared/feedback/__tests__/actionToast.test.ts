import { describe, expect, it } from "vitest";
import { responseWarnings } from "../actionToast";

describe("responseWarnings", () => {
  it("reads string warnings from an API response", () => {
    expect(responseWarnings({ warnings: ["a", 1, "b"] })).toEqual(["a", "b"]);
    expect(responseWarnings(null)).toEqual([]);
  });
});
