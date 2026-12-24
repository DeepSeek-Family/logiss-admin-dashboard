import { describe, expect, it } from "vitest";
import {
  bulkAssignCheck,
  isAssignReasonRefusal,
  warningsNeedReason,
  withAssignReason,
} from "../assignWarnings";
import { bookByFor } from "../pickupTime";
import { suggestDrivers } from "../suggestDriver";
import { driverAssignConfirm } from "../tripActions";

describe("a conflict needs a reason", () => {
  it.each([
    ["Hasib already has trip #LOGISS-970FE9 at 9:00 AM, less than an hour from this pickup.", true],
    ["Hasib has no active vehicle.", true],
    ["Hasib's vehicle may not fit a Wheelchair rider.", true],
    ["Hasib is off duty.", false],
    ["Hasib's License expires on 12/28/2026.", false],
  ])("%s", (warning, needed) => {
    expect(warningsNeedReason([warning])).toBe(needed);
    expect(Boolean(driverAssignConfirm({ ref: "#B", noun: "Trip", driverName: "Hasib", warnings: [warning] }).reasonRequired)).toBe(needed);
  });
  it("the server's answer counts even when the text is unknown; unassign never asks", () => {
    expect(driverAssignConfirm({ ref: "#B", noun: "Trip", driverName: "H", warnings: ["New rule."], needsReason: true }).reasonRequired).toBe(true);
    expect(driverAssignConfirm({ ref: "#B", noun: "Trip", previousDriverName: "Ann", warnings: [] }).reasonRequired).toBeFalsy();
  });
  it("sends only a typed reason", () => {
    expect(withAssignReason({ driverId: "d" }, "  van is free ")).toEqual({ driverId: "d", assignOverrideReason: "van is free" });
    expect(withAssignReason({ driverId: "d" }, "  ")).toEqual({ driverId: "d" });
  });
  it("recognises only the server's reason refusal", () => {
    const message = "Hasib has no active vehicle. Enter a reason to assign anyway.";
    expect(isAssignReasonRefusal({ status: 409, data: { message } })).toBe(true);
    expect(isAssignReasonRefusal({ status: 409, data: { message: "Trip changed, reload" } })).toBe(false);
    expect(isAssignReasonRefusal({ status: 500, data: { message } })).toBe(false);
    expect(isAssignReasonRefusal(undefined)).toBe(false);
  });
});

describe("bulkAssignCheck", () => {
  const trips = (...times: string[]) =>
    times.map((t, i) => ({ id: String(i), label: `#${i}`, scheduledTime: `2026-12-24T${t}:00Z` }));
  const fine = async () => ({ warnings: [] });
  it("ticked trips that overlap each other need a reason; an hour apart is fine", async () => {
    const clash = await bulkAssignCheck({ trips: trips("10:00", "09:01"), clientWarnings: [], check: fine });
    expect(clash).toEqual({ needsReason: true, warnings: ["Selected trips overlap each other: #1, #0."] });
    expect(await bulkAssignCheck({ trips: trips("10:00", "09:00"), clientWarnings: [], check: fine })).toEqual({ needsReason: false, warnings: [] });
  });
  it("names the trip of a server warning", async () => {
    const r = await bulkAssignCheck({
      trips: trips("08:00", "12:00"),
      clientWarnings: [],
      check: async (id) => {
        if (id === "0") return { warnings: [] };
        return { warnings: ["Hasib has no active vehicle."], needsReason: true };
      },
    });
    expect(r).toEqual({ needsReason: true, warnings: ["#1: Hasib has no active vehicle."] });
  });
});

it("a check that failed or came back empty is never read as no conflicts", async () => {
  const input = { trips: [{ id: "0", label: "#0" }, { id: "1", label: "#1" }], clientWarnings: [] };
  await expect(
    bulkAssignCheck({ ...input, check: async (id) => (id === "0" ? { warnings: [] } : Promise.reject(new Error("offline"))) }),
  ).rejects.toThrow("offline");
});

describe("Book by follows the chosen pickup (QA-04)", () => {
  const s = { pickupTime24: "10:00", latestBookingAt: "2026-12-24T13:00:00Z", minimumNoticeHours: 2 };
  const NY = "America/New_York";
  const now = Date.parse("2026-12-24T13:30:00Z");
  it("suggested, later and earlier pickups", () => {
    expect(bookByFor(s, "10:00", NY, now)).toEqual({ label: "Dec 24, 8:00 AM", missed: true });
    expect(bookByFor(s, "12:30", NY, now)).toEqual({ label: "Dec 24, 10:30 AM", missed: false });
    expect(bookByFor(s, "09:00", NY, now)).toEqual({ label: "Dec 24, 7:00 AM", missed: true });
    expect(bookByFor(s, "", NY, now)?.label).toBe("Dec 24, 8:00 AM");
  });
  it("nothing without a notice rule or a suggestion", () => {
    expect(bookByFor(null, "10:00", NY)).toBeNull();
    expect(bookByFor({ ...s, minimumNoticeHours: 0 }, "10:00", NY)).toBeNull();
    expect(bookByFor({ ...s, latestBookingAt: null }, "10:00", NY)).toBeNull();
  });
});

describe("driver picker ranks by miles", () => {
  const at = (mi: number) => [-77.5 + mi / 54.9, 37.4];
  const driver = (id: string, mi: number | null) => ({ id, name: id, onDuty: true, vehicle: mi == null ? { type: "Sedan" } : { depotLocation: at(mi) } });
  const trip = { id: "t", scheduledTime: "2026-12-24T15:00:00Z", pickup: "A", dropoff: "B", pickupLocationRaw: at(0), dropOffLocationRaw: at(5) };
  it("the closer depot comes first and the miles are shown", () => {
    const r: any[] = suggestDrivers(trip as any, [driver("far", 25), driver("near", 2)] as any, []);
    expect(r[0].driver.id).toBe("near");
    expect(r[0].tags.join()).toMatch(/2\.\d mi to pickup/);
  });
  it("no coordinates: no miles claimed", () => {
    const r: any[] = suggestDrivers(trip as any, [driver("x", null)] as any, []);
    expect(r[0].toPickupMiles).toBeNull();
    expect(r[0].tags.join()).not.toMatch(/mi to pickup/);
  });
});
