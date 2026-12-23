// QA retest 23 Dec 2026 (P2): Scheduled page "TODAY" / Total Trips, and the
// trip number in assignment error toasts. Browser in Dhaka, 10:18 PM Eastern.
process.env.TZ = "Asia/Dhaka";

import { afterEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { businessTodayDate, formatLocalDateKey, isBusinessToday } from "../dateTime";
import { scheduleTotalTrips } from "../schedule";
import { tripErrorTitle } from "@/features/bookings/utils/tripActions";

// 03:18 UTC on Dec 23 = 10:18 PM on Dec 22 in Virginia, 9:18 AM Dec 23 in Dhaka.
const NOW = new Date("2026-12-23T03:18:00Z");
const src = (p: string) => readFileSync(resolve(__dirname, p), "utf8");

afterEach(() => {
  vi.useRealTimers();
});

describe("P2a: Scheduled 'TODAY' is the business day", () => {
  it("the browser is already on 12/23 but the business day is 12/22", () => {
    expect(formatLocalDateKey(NOW)).toBe("2026-12-23");
    expect(formatLocalDateKey(businessTodayDate(NOW))).toBe("2026-12-22");
  });

  it("12/22 is today, 12/23 is not", () => {
    expect(isBusinessToday(new Date(2026, 11, 22), NOW)).toBe(true);
    expect(isBusinessToday(new Date(2026, 11, 23), NOW)).toBe(false);
  });

  it("defaults to the business day with the real clock too", () => {
    vi.useFakeTimers().setSystemTime(NOW);
    expect(formatLocalDateKey(businessTodayDate())).toBe("2026-12-22");
    expect(isBusinessToday(new Date(2026, 11, 22))).toBe(true);
  });

  it("the Scheduled page uses the business day for TODAY, the Today button and the first load", () => {
    const tab = src("../../components/ScheduleTab.tsx");
    expect(tab).toContain("const isToday = isBusinessToday(selectedDate);");
    expect(tab).toContain("useState<Date>(() => businessTodayDate())");
    expect(tab).toContain("setSelectedDate(businessTodayDate())");
    expect(tab).not.toMatch(/isSameCalendarDay\(selectedDate, new Date\(\)\)/);
    expect(tab).not.toMatch(/setSelectedDate\(new Date\(\)\)/);
    // The "now" line is on the business clock, not the browser's hour.
    expect(tab).toContain("pctFromMinutes(businessMinutesNow())");
    const page = src("../../TripHistoryPage.tsx");
    expect(page).toContain("serviceDate: formatLocalDateKey(businessTodayDate())");
  });
});

describe("P2b: Total Trips counts the selected date", () => {
  const onboarding = { todayTotalTrips: 9 };

  it("another day shows its own count, not today's 9 (QA: 12/23 showed 9, listed 3)", () => {
    expect(scheduleTotalTrips(false, onboarding, 3, 3)).toBe(3);
  });

  it("today keeps the server's count for today", () => {
    expect(scheduleTotalTrips(true, onboarding, 9, 9)).toBe(9);
  });

  it("uses the server total of the day when the list is longer than what was loaded", () => {
    expect(scheduleTotalTrips(false, onboarding, 240, 200)).toBe(240);
    expect(scheduleTotalTrips(false, undefined, undefined, 4)).toBe(4);
  });

  it("the page loads the whole day (not the API's default 10) and passes the day's total", () => {
    const page = src("../../TripHistoryPage.tsx");
    expect(page).toContain("{ ...scheduleQueryParams, limit: 200 }");
    expect(page).toContain("listTotal={scheduleResponse?.pagination?.total}");
  });
});

describe("P2: assignment error toasts name the trip", () => {
  const OFF_DUTY =
    "This driver is off duty and the pickup is less than 2 hours away. Assign a driver who is on duty.";

  it("prefixes the trip number", () => {
    expect(tripErrorTitle("#LOGISS-29BA43", OFF_DUTY)).toBe(`#LOGISS-29BA43: ${OFF_DUTY}`);
  });

  it("does not repeat a number the message already has", () => {
    const msg = "LOGISS-29BA43 is closed: only notes can be edited.";
    expect(tripErrorTitle("#LOGISS-29BA43", msg)).toBe(msg);
    expect(tripErrorTitle("#LOGISS-29BA43", `#LOGISS-29ba43: ${OFF_DUTY}`)).toBe(
      `#LOGISS-29ba43: ${OFF_DUTY}`,
    );
  });

  it("works with a ref written without '#'", () => {
    expect(tripErrorTitle("LOGISS-29BA43", "Failed to assign driver")).toBe(
      "#LOGISS-29BA43: Failed to assign driver",
    );
  });

  it("every single-trip assign path uses it in its one error toast", () => {
    const bookings = src("../../../bookings/BookingsPage.tsx");
    expect(bookings).toContain(
      'title: tripErrorTitle(ref, "Approve the booking before assigning a driver")',
    );
    expect(bookings).toContain("title: tripErrorTitle(ref, apiErrorMessage(e, failTitle))");
    expect(bookings).toContain(
      'title: tripErrorTitle(ref, apiErrorMessage(e, "Failed to assign driver"))',
    );
    expect(bookings).not.toMatch(/title: apiErrorMessage\(e, "Failed to assign driver"\)/);
    const history = src("../../TripHistoryPage.tsx");
    expect(history).toContain(
      'title: tripErrorTitle(ref, apiErrorMessage(e, "Failed to update trip"))',
    );
  });
});
