import { describe, expect, it } from "vitest";
import { isYmd, parseNamedTrips, pickupMinutes } from "../daySummaryLink";

describe("day summary link", () => {
  it("reads the named trips with their status in the alert", () => {
    const named = parseNamedTrips("66b000000000000000d06685.in-progress,66b000000000000000970ff7,junk");
    expect([...named]).toEqual([
      ["66b000000000000000d06685", "in-progress"],
      ["66b000000000000000970ff7", ""],
    ]);
    expect(parseNamedTrips(null).size).toBe(0);
  });

  it("checks the date and sorts by time of day", () => {
    expect(isYmd("2026-12-24")).toBe(true);
    expect(isYmd("2026-13-40")).toBe(false);
    expect(isYmd("")).toBe(false);
    const times = ["01:00 PM", "", "12:15 AM", "09:30 AM", "12:00 PM"];
    expect([...times].sort((a, b) => pickupMinutes(a) - pickupMinutes(b))).toEqual([
      "12:15 AM", "09:30 AM", "12:00 PM", "01:00 PM", "",
    ]);
  });
});
