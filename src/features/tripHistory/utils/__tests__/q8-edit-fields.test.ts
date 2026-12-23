// QA 23 Dec 2026 round 8 (P0): every Edit Details field reaches the API, and
// a change that is not saved is never a plain "updated" toast.
import { describe, expect, it } from "vitest";
import { mapApiBooking, mapPatchToApiPayload } from "@/features/bookings/utils/helpers";
import {
  editOutcome,
  notSavedSentence,
  serverUnsavedFields,
  unsentEditFields,
} from "@/features/bookings/utils/unsavedFields";
import { auditChangeLines } from "@/features/bookings/utils/helpers";
import { changedOnlyPatch, editDetailsPatch, mobilityOptions, pickMobility } from "../tripPanel";

const BOOKING = "64b7f0c2a1b2c3d4e5f6b001";
const RIDER = "64b7f0c2a1b2c3d4e5f60001";
const AMB = "64b7f0c2a1b2c3d4e5f6d001";
const WC = "64b7f0c2a1b2c3d4e5f6d002";
const MOBILITIES = [
  { _id: AMB, name: "Ambulatory", price: 0, status: true },
  { _id: WC, name: "Wheelchair", price: 15, status: true },
  { _id: "64b7f0c2a1b2c3d4e5f6d003", name: "Retired", price: 0, status: false },
];

/** LOGISS-29B994 as the panel loads it (pending, Ambulatory). */
const trip = mapApiBooking({
  _id: BOOKING,
  tripNumber: "LOGISS-29B994",
  userId: { _id: RIDER, firstName: "Ann", lastName: "Lee", contact: "+18045550100" },
  mobilityRequirements: { _id: AMB, name: "Ambulatory", price: 0 },
  bookingStatus: "pending",
  isApproved: "pending",
  serviceDate: "2026-12-21",
  pickupTime: "10:00 AM",
  appointmentTime: "11:00 AM",
  tripType: "one-way",
  tripReason: "Medical",
  programContext: "",
  passengerSeats: 1,
  tripNote: "",
  pickupLocation: [-77.5, 37.4],
  dropOffLocation: [-77.4, 37.5],
} as any) as any;

const saved = {
  scheduledDate: "2026-12-21",
  scheduledTimeOfDay: "10:00",
  requestedPickup: "10:00",
  appointmentTime: "11:00",
  returnTime: "",
  type: "one-way",
  reason: "Medical",
  source: "",
  pickup: "",
  stops: [] as string[],
  dropoff: "",
  phone: "+18045550100",
  age: 70,
  mobility: "Ambulatory",
  mobilityId: AMB,
  passengers: 1,
  escort: "",
  notes: "",
  privateNotes: "",
};
const payloadFor = (edit: Partial<typeof saved>) =>
  mapPatchToApiPayload(
    changedOnlyPatch(editDetailsPatch({ ...saved, ...edit }, trip), editDetailsPatch(saved, trip)),
  );

describe("P0: Mobility Need Ambulatory -> Wheelchair is sent", () => {
  const options = mobilityOptions(MOBILITIES, { id: AMB, name: "Ambulatory" });

  it("choices are the active Mobility setup entries, by id", () => {
    expect(options).toEqual([
      { id: AMB, name: "Ambulatory" },
      { id: WC, name: "Wheelchair" },
    ]);
  });

  it("the trip's own mobility stays a choice when inactive or the list is not loaded", () => {
    expect(mobilityOptions(undefined, { id: AMB, name: "Ambulatory" })).toEqual([
      { id: AMB, name: "Ambulatory" },
    ]);
  });

  it("picking Wheelchair sends its id (was: only the name, which was dropped)", () => {
    const picked = pickMobility(WC, options);
    expect(picked).toEqual({ mobilityId: WC, mobility: "Wheelchair" });
    expect(payloadFor(picked)).toEqual({ mobilityRequirements: WC });
  });

  it("PREVIOUS BEHAVIOUR (regression guard): a name-only change is caught, not sent silently", () => {
    const patch = changedOnlyPatch(
      editDetailsPatch({ ...saved, mobility: "Wheelchair" }, trip),
      editDetailsPatch(saved, trip),
    );
    // The name alone is no longer part of the patch, so nothing is sent...
    expect(mapPatchToApiPayload(patch)).toEqual({});
    // ...and a mobility patch without an id is named in the toast.
    expect(unsentEditFields({ mobility: "Wheelchair" }, {})).toEqual(["Mobility"]);
  });
});

describe("P0: every other Edit Details field reaches the API", () => {
  const cases: [string, Partial<typeof saved>, Record<string, unknown>][] = [
    ["passengers", { passengers: 3 }, { passengerSeats: 3 }],
    ["trip type", { type: "round-trip" }, { tripType: "round-trip" }],
    ["trip reason", { reason: "Dialysis" }, { tripReason: "Dialysis" }],
    ["program context", { source: "Waiver" }, { programContext: "Waiver" }],
    ["driver instructions", { notes: "Gate 12" }, { tripNote: "Gate 12" }],
    ["private note", { privateNotes: "Called" }, { internalPrivateNote: "Called" }],
    ["appointment", { appointmentTime: "11:30" }, { appointmentTime: "11:30 AM" }],
    ["return time", { returnTime: "14:00" }, { returnTime: "02:00 PM" }],
    ["pickup time", { scheduledTimeOfDay: "09:15", requestedPickup: "09:15" }, { pickupTime: "09:15 AM" }],
    ["date", { scheduledDate: "2026-12-22" }, { serviceDate: "2026-12-22" }],
  ];
  it.each(cases)("%s", (_name, edit, expected) => {
    const payload = payloadFor(edit);
    expect(payload).toMatchObject(expected);
    expect(unsentEditFields(changedOnlyPatch(editDetailsPatch({ ...saved, ...edit }, trip), editDetailsPatch(saved, trip)), payload)).toEqual([]);
  });

  it("addresses and driver (added by the panel after the diff) reach the API", () => {
    const payload = mapPatchToApiPayload({
      pickupLocation: [37.3, -77.6],
      pickupAddress: "1 Main St",
      dropOffLocation: [37.6, -77.3],
      dropOffAddress: "2 Oak Ave",
      stopAddress: [37.45, -77.45],
      stopAddressText: "3 Elm Rd",
      driverId: "64b7f0c2a1b2c3d4e5f60003",
    });
    expect(payload).toMatchObject({
      pickupAddress: "1 Main St",
      dropOffAddress: "2 Oak Ave",
      stopAddressText: "3 Elm Rd",
      driverId: "64b7f0c2a1b2c3d4e5f60003",
    });
    for (const k of ["pickupLocation", "dropOffLocation", "stopAddress"]) expect(payload[k]).toBeDefined();
  });

  it("phone, age and escort are not trip data: never in the patch (shown read-only)", () => {
    const patch = changedOnlyPatch(
      editDetailsPatch({ ...saved, phone: "+15550000000", age: 71, escort: "Daughter" }, trip),
      editDetailsPatch(saved, trip),
    );
    expect(patch).toEqual({});
  });
});

describe("P0: no plain success when a change was not saved", () => {
  const base = { ref: "#LOGISS-29B994", title: "#LOGISS-29B994 updated", warnings: [] as string[] };

  it("saved as asked: plain success title", () => {
    const payload = { mobilityRequirements: WC };
    const res = { data: { _id: BOOKING, mobilityRequirements: WC } };
    expect(editOutcome({ ...base, patch: { mobilityId: WC, mobilityRequirements: WC }, payload, res })).toEqual({
      title: "#LOGISS-29B994 updated",
      warnings: [],
    });
  });

  it("server reports ignoredFields: one toast, its own warning line kept, title says so", () => {
    const payload = { mobilityRequirements: WC };
    const res = { data: { _id: BOOKING }, ignoredFields: ["mobilityRequirements"], warnings: ["Mobility was not saved."] };
    expect(serverUnsavedFields(payload, res)).toEqual(["Mobility"]);
    expect(
      editOutcome({ ...base, patch: { mobilityRequirements: WC }, payload, res, warnings: res.warnings }),
    ).toEqual({
      title: "Not every change to #LOGISS-29B994 was saved",
      warnings: ["Mobility was not saved."],
    });
  });

  it("older server (no ignoredFields): the returned trip still has the old mobility", () => {
    const payload = { mobilityRequirements: WC };
    const res = { data: { _id: BOOKING, mobilityRequirements: { _id: AMB, name: "Ambulatory" } } };
    expect(editOutcome({ ...base, patch: { mobilityRequirements: WC }, payload, res })).toEqual({
      title: "Not every change to #LOGISS-29B994 was saved",
      warnings: ["Mobility was not saved."],
    });
  });

  it("a payment answer (no trip) is not compared", () => {
    expect(serverUnsavedFields({ tripNote: "x" }, { data: { paymentStatus: "paid" } })).toEqual([]);
  });

  it("sentence wording", () => {
    expect(notSavedSentence(["Mobility", "Passengers", "Trip reason"])).toBe(
      "Mobility, Passengers and Trip reason were not saved.",
    );
  });
});

describe("P1: fare lines in the trail are in dollars", () => {
  it("LOGISS-29B994 drop-off change", () => {
    expect(
      auditChangeLines([
        { field: "organizationContribution", from: 29.16, to: 19.97 },
        { field: "totalPrice", from: 39.16, to: 29.97 },
        { field: "mobilityRequirements", from: "Ambulatory", to: "Wheelchair" },
      ]),
    ).toEqual(["Payer charge: $29.16 → $19.97", "Total: $39.16 → $29.97", "Mobility: Ambulatory → Wheelchair"]);
  });
});
