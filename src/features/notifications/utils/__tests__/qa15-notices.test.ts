import { describe, expect, it } from "vitest";
import { mapApiNotification, noticeLink } from "../mapNotification";

const base = { _id: "n1", sender: "", text: "" };

describe("QA 25 Dec 2026: notices", () => {
  it("a notice that points at the notification list has no Open", () => {
    const n = mapApiNotification({ ...base, text: "Hello", link: "/notifications" });
    expect(n.link).toBeNull();
    expect(n.action).toBeNull();
  });

  it("older daily summary / unresolved notices lead to their day", () => {
    expect(
      noticeLink({ event: "ops.daily_summary", text: "Daily summary 12/24/2026", link: "/notifications" }),
    ).toBe("/day-summary?date=2026-12-24");
    expect(
      noticeLink({ event: "ops.unresolved_trips", text: "Unresolved trips 12/24/2026", link: "/bookings" }),
    ).toBe("/day-summary?date=2026-12-24");
  });

  it("keeps the trips a new notice names, and other links", () => {
    const link = "/day-summary?date=2026-12-24&trips=66b000000000000000d06685.confirmed";
    expect(noticeLink({ event: "ops.unresolved_trips", text: "", link })).toBe(link);
    expect(noticeLink({ text: "", link: "/bookings?bookingId=1" })).toBe("/bookings?bookingId=1");
    expect(noticeLink({ text: "", link: "//evil.example" })).toBeNull();
  });

  it("an acknowledged escalation is history, with who handled it", () => {
    const row = {
      ...base,
      event: "system.escalation",
      text: "Not acknowledged: No driver",
      description: "Nobody acknowledged it.",
      urgency: "urgent" as const,
    };
    expect(mapApiNotification(row)).toMatchObject({ urgent: true, needsAck: true });
    const done = mapApiNotification({
      ...row,
      acknowledgedAt: "2026-12-25T10:00:00Z",
      acknowledgedBy: { firstName: "Kim", lastName: "Lee" },
    });
    expect(done).toMatchObject({
      urgent: false,
      needsAck: false,
      type: "info",
      title: "Acknowledged late: No driver",
      acknowledgedBy: "Kim Lee",
    });
  });
});
