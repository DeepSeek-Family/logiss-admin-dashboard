import { describe, expect, it } from "vitest";
import { chosenAddressText } from "../GoogleAddressInput";

describe("QA 24 Dec 2026: a chosen address keeps its house number and city", () => {
  const shown = "100 Main St, Richmond, VA, USA";
  it("keeps the suggestion when the details name only the street", () => {
    expect(chosenAddressText(shown, "Main St, Virginia, USA")).toBe(shown);
    expect(chosenAddressText(shown, "Main St, Virginia 21003, USA")).toBe(shown);
  });
  it("uses the fuller details otherwise", () => {
    expect(chosenAddressText(shown, "100 Main St, Richmond, VA 23219, USA")).toBe(
      "100 Main St, Richmond, VA 23219, USA",
    );
    expect(chosenAddressText("City Hospital, Richmond, VA, USA", "5 Care Way, Richmond, VA 23219, USA")).toBe(
      "5 Care Way, Richmond, VA 23219, USA",
    );
  });
  it("falls back to the suggestion without details", () => {
    expect(chosenAddressText(shown, null)).toBe(shown);
  });
});
