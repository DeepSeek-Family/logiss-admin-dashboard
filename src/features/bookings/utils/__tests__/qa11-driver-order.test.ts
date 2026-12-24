import { describe, expect, it } from "vitest";
import { suggestDrivers } from "../suggestDriver";

const at = (mi: number) => [-77.5 + mi / 54.9, 37.4];
const trip = { id: "t", mobility: "Ambulatory", scheduledTime: "2026-12-28T15:00:00Z", pickup: "A", dropoff: "B", pickupLocationRaw: at(0), dropOffLocationRaw: at(5) };
const d = (name: string, onDuty: boolean, mi?: number | null) => ({
  id: name, name, onDuty, vehicle: mi === undefined ? undefined : { type: "Sedan", ...(mi == null ? {} : { depotLocation: at(mi) }) },
});
const order = (drivers: any[], trips: any[] = [], t: any = trip) => suggestDrivers(t, drivers, trips).map((s) => s.driver.name);

describe("driver order (QA 24 Dec 2026)", () => {
  it("can take the trip, then on duty, then distance", () => {
    expect(order([d("offNoVehicle", false), d("onNoVehicle", true), d("offVehicleFar", false, 29), d("onVehicleFar", true, 25), d("onVehicleNear", true, 2)])).toEqual([
      "onVehicleNear", "onVehicleFar", "offVehicleFar", "onNoVehicle", "offNoVehicle",
    ]);
  });
  it("an overlapping trip or a wrong vehicle goes below an off-duty driver who can go", () => {
    const busy = [{ ...trip, id: "x", driverId: "busy", status: "assigned" }];
    expect(order([d("busy", true, 1), d("off", false, 20)], busy)).toEqual(["off", "busy"]);
    const van = { id: "van", name: "van", onDuty: false, vehicle: { type: "Wheelchair Van" } };
    expect(order([d("sedan", true, 1), van], [], { ...trip, mobility: "Wheelchair" })).toEqual(["van", "sedan"]);
  });
  it("a known short distance is not worse than an unknown one", () => {
    expect(order([d("unknown", true, null), d("near", true, 5)])).toEqual(["near", "unknown"]);
  });
  it("never recommends a driver without a vehicle", () => {
    expect(suggestDrivers(trip, [d("a", true)], [])[0].recommended).toBe(false);
  });
});
