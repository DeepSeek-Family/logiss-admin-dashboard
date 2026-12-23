// QA 23 Dec 2026 round 8, VERIFY (QA could not test it): Scheduled "TODAY"
// is the Eastern business day with the browser in Asia/Dhaka, at 9 PM ET and
// just after midnight ET. Round 7's test (q7-sched-toast) covers 10:18 PM ET
// and the page wiring (ScheduleTab uses isBusinessToday / businessTodayDate).
process.env.TZ = "Asia/Dhaka";

import { afterEach, describe, expect, it, vi } from "vitest";
import { businessTodayDate, formatLocalDateKey, isBusinessToday } from "../dateTime";

afterEach(() => {
  vi.useRealTimers();
});

// December: Eastern = UTC-5, Dhaka = UTC+6 (11 hours ahead).
const CASES: [string, string, string, string][] = [
  // label, instant, Dhaka calendar day, Eastern business day
  ["9:00 PM ET on 12/23 (8:00 AM 12/24 in Dhaka)", "2026-12-24T02:00:00Z", "2026-12-24", "2026-12-23"],
  ["12:05 AM ET on 12/24 (11:05 AM 12/24 in Dhaka)", "2026-12-24T05:05:00Z", "2026-12-24", "2026-12-24"],
  // A minute before midnight ET is still the old day.
  ["11:59 PM ET on 12/23", "2026-12-24T04:59:00Z", "2026-12-24", "2026-12-23"],
];

describe("Scheduled TODAY uses the Eastern date (browser in Asia/Dhaka)", () => {
  it("the test really runs in Dhaka", () => {
    expect(new Date("2026-12-24T02:00:00Z").getTimezoneOffset()).toBe(-360);
  });

  it.each(CASES)("%s", (_label, iso, dhakaDay, easternDay) => {
    const now = new Date(iso);
    expect(formatLocalDateKey(now)).toBe(dhakaDay);
    expect(formatLocalDateKey(businessTodayDate(now))).toBe(easternDay);
    const [y, m, d] = easternDay.split("-").map(Number);
    expect(isBusinessToday(new Date(y, m - 1, d), now)).toBe(true);
    const other = new Date(y, m - 1, d + (easternDay === dhakaDay ? -1 : 1));
    expect(isBusinessToday(other, now)).toBe(false);
    // Same with the real clock (the page calls these without an argument).
    vi.useFakeTimers().setSystemTime(now);
    expect(formatLocalDateKey(businessTodayDate())).toBe(easternDay);
    expect(isBusinessToday(new Date(y, m - 1, d))).toBe(true);
    vi.useRealTimers();
  });
});
