import { describe, expect, it } from "vitest";
import { sessionsForDay } from "../trackHelpers";

const now = new Date("2026-12-25T15:00:00Z");
const log = (startTime: string, endTime: string | null) =>
  [{ sessions: [{ startTime, endTime }] }] as never;

describe("QA 25 Dec 2026: duty sessions left open", () => {
  it("a session open since Dec 19 shows on Dec 25 with its start date, marked stale", () => {
    const [s] = sessionsForDay(log("2026-12-19T13:00:00Z", null), "2026-12-25", now);
    expect(s).toMatchObject({ open: true, stale: true, startedOn: "12/19/2026" });
    expect(s.window.start).toBe("00:00");
  });

  it("today's shift is not stale and needs no date", () => {
    const [s] = sessionsForDay(log("2026-12-25T13:00:00Z", null), "2026-12-25", now);
    expect(s).toMatchObject({ open: true, stale: false, startedOn: "" });
  });

  it("a long session that ended is not called stale", () => {
    const [s] = sessionsForDay(log("2026-12-23T13:00:00Z", "2026-12-25T14:00:00Z"), "2026-12-25", now);
    expect(s).toMatchObject({ open: false, stale: false, startedOn: "12/23/2026" });
  });
});
