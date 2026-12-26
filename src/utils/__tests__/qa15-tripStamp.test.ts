import { describe, expect, it } from "vitest";
import {
  formatInstantWithZone,
  stampToWall,
  tripStampInstant,
  wallToInstant,
  wallToStamp,
} from "../tripStamp";
import { auditChangeLines } from "@/features/bookings/utils/helpers";
import { formatAuditField } from "@/features/systemLogs/utils/formatters";

describe("QA 25 Dec 2026: driver times are saved in UTC and shown in Eastern time", () => {
  it("shows the arrival the export prints (D06685: 4:08 PM, not 9:08 PM)", () => {
    expect(stampToWall("2026-12-24 21:08:12")).toBe("2026-12-24T16:08");
    expect(formatInstantWithZone("2026-12-24 21:08:12")).toBe("12/24/2026, 4:08 PM EST");
    expect(formatInstantWithZone("2026-07-01 20:00:00")).toBe("07/01/2026, 4:00 PM EDT");
  });

  it("saves a typed Eastern time as UTC, across midnight and DST", () => {
    expect(wallToStamp("2026-12-24T16:08")).toBe("2026-12-24 21:08:00");
    expect(wallToStamp("2026-12-24T22:30")).toBe("2026-12-25 03:30:00");
    expect(wallToStamp("2026-07-01T16:00")).toBe("2026-07-01 20:00:00");
    // The day clocks change (2026-11-01, 2 AM): before and after.
    expect(wallToStamp("2026-11-01T00:30")).toBe("2026-11-01 04:30:00");
    expect(wallToStamp("2026-11-01T12:00")).toBe("2026-11-01 17:00:00");
  });

  it("round-trips, and clears", () => {
    for (const s of ["2026-03-08 06:59:00", "2026-03-08 07:00:00", "2026-12-31 23:59:00"]) {
      expect(wallToStamp(stampToWall(s))).toBe(s);
    }
    expect(wallToStamp("")).toBe("");
    expect(stampToWall("")).toBe("");
    expect(tripStampInstant("not a time")).toBeNull();
    expect(wallToInstant("2026-12-24")).toBeNull();
  });

  it("keeps an ISO time with its own zone", () => {
    expect(stampToWall("2026-12-24T21:08:12.000Z")).toBe("2026-12-24T16:08");
  });

  it("audit lines and System Logs use the same time", () => {
    const [line] = auditChangeLines([{ field: "driverArrivedAt", from: "", to: "2026-12-24 21:08:12" }]);
    expect(line).toContain("12/24/2026, 4:08 PM EST");
    expect(formatAuditField("driverArrivedAt", "2026-12-24 21:08:12")).toBe("12/24/2026, 4:08 PM EST");
    expect(formatAuditField("pickupTime", "04:08 PM")).toBe("04:08 PM");
  });
});
