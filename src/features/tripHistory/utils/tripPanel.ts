/**
 * Trip details panel helpers (QA 12/22 round 6 #1): a trip opened by id (from
 * a notification) shows the same rider / driver as from a list, and Edit >
 * Save sends only what staff changed.
 */

const part = (v: unknown) => (typeof v === "string" ? v.trim() : "");
const fullName = (p: Record<string, any>) =>
  [part(p.firstName), part(p.lastName)].filter(Boolean).join(" ");

/** GET /booking/:id answers `[]` when the trip is missing / out of scope. */
export const bookingFromByIdResponse = <T extends { _id?: unknown }>(
  data: T | unknown[] | null | undefined,
): T | null =>
  data && !Array.isArray(data) && typeof data === "object" && (data as T)._id ? (data as T) : null;

type PanelDriver = {
  id: string;
  name: string;
  initials: string;
  phone?: string;
  rating?: number;
  onDuty?: boolean;
  vehicle?: { make?: string; model?: string; plate?: string; type?: string } | null;
  [k: string]: unknown;
};

/**
 * The trip's driver for the panel: from the drivers list when it is there,
 * else from the driver the trip itself carries (mapApiBooking keeps the
 * populated name / phone / rating). The Bookings page loads its drivers list
 * only on one tab, so a trip opened from a notification read "No driver
 * assigned" (QA 12/22 round 6 #1).
 */
export const tripPanelDriver = (
  trip:
    | {
        driverId?: unknown;
        driverName?: string;
        driverPhone?: string;
        driverRating?: number;
        driverProfile?: string;
      }
    | null
    | undefined,
  drivers: PanelDriver[] | null | undefined,
  driverId: string,
): PanelDriver | undefined => {
  if (!driverId) return undefined;
  const listed = (drivers || []).find((d) => String(d?.id) === String(driverId));
  if (listed) return listed;
  const raw = trip?.driverId;
  const tripDriverId =
    raw && typeof raw === "object"
      ? String((raw as { _id?: unknown; id?: unknown })._id ?? (raw as { id?: unknown }).id ?? "")
      : String(raw ?? "");
  if (!tripDriverId || tripDriverId !== String(driverId)) return undefined;
  const obj = raw && typeof raw === "object" ? (raw as Record<string, any>) : {};
  const name = String(trip?.driverName || "").trim() || fullName(obj);
  if (!name) return undefined;
  const rating = Number(trip?.driverRating ?? obj.driverRating);
  return {
    id: tripDriverId,
    _id: tripDriverId,
    name,
    initials:
      name
        .split(/\s+/)
        .map((w) => w[0])
        .join("")
        .slice(0, 2)
        .toUpperCase() || "D",
    phone: String(trip?.driverPhone || obj.contact || obj.phone || "").trim() || undefined,
    rating: Number.isFinite(rating) && rating > 0 ? rating : undefined,
    profile: trip?.driverProfile ?? obj.profile,
  };
};

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/**
 * Edit > Save: only the keys whose value differs from the same patch built
 * from the trip as saved. A field the user did not touch is never sent, so a
 * value the panel could not load (rider, phone, mobility) can't overwrite
 * real data.
 */
export const changedOnlyPatch = (
  next: Record<string, unknown>,
  saved: Record<string, unknown>,
): Record<string, unknown> => {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(next)) {
    if (!same(v, saved[k])) out[k] = v;
  }
  return out;
};

/**
 * QA 12/22 round 6 #7: a status change to Cancelled that did not come from the
 * cancel dialog opens it (reason + note + cancel rules), as on Bookings.
 */
export const needsCancelDialog = (
  patch: Record<string, unknown> | null | undefined,
  skipConfirm?: boolean,
): boolean =>
  !skipConfirm && String(patch?.status ?? patch?.bookingStatus ?? "").toLowerCase() === "cancelled";

// "HH:MM" → "h:MM AM/PM" for storage/display consistency with the rest of the app.
export const to12h = (hhmm?: string): string => {
  if (!hhmm) return "";
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(hhmm);
  let h = parseInt(m[1], 10);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
};

/** A mobility type staff can pick (Mobility setup list). */
export type MobilityOption = { id: string; name: string };

/**
 * QA round 8 (P0): the Mobility Need choices, by id, from the Mobility setup
 * list (active ones). The trip's own mobility stays a choice even when it is
 * inactive or the list is not loaded, so opening the editor changes nothing.
 */
export const mobilityOptions = (
  list: { _id?: unknown; id?: unknown; name?: unknown; status?: unknown }[] | null | undefined,
  current: { id?: string; name?: string },
): MobilityOption[] => {
  const out: MobilityOption[] = [];
  for (const m of Array.isArray(list) ? list : []) {
    const id = String(m?._id ?? m?.id ?? "");
    if (!id || m?.status === false) continue;
    out.push({ id, name: String(m?.name ?? "").trim() || "Unknown" });
  }
  if (current.id && !out.some((o) => o.id === current.id)) {
    out.unshift({ id: current.id, name: current.name || "Unknown" });
  }
  return out;
};

/** Form values for a picked mobility id: the id (sent) and its name (shown). */
export const pickMobility = (
  id: string,
  options: MobilityOption[],
): { mobilityId: string; mobility: string } => ({
  mobilityId: id,
  mobility: options.find((o) => o.id === id)?.name ?? "",
});

/** Edit Details form fields the patch reads. */
export type EditDetailsPatchForm = {
  scheduledDate: string;
  scheduledTimeOfDay: string;
  requestedPickup: string;
  appointmentTime: string;
  returnTime: string;
  type: string;
  reason: string;
  source: string;
  pickup: string;
  stops: string[];
  dropoff: string;
  phone: string;
  age: string | number;
  mobility: string;
  mobilityId: string;
  passengers: string | number;
  escort: string;
  notes: string;
  privateNotes: string;
};

/**
 * The trip-details patch for a form (Edit Details > Save). Built for both the
 * edited form and the form as saved; only the difference is sent
 * (changedOnlyPatch). No fare: the server re-prices from its contract.
 */
export const editDetailsPatch = (f: EditDetailsPatchForm, trip: any): Record<string, any> => {
  const scheduledTimeOfDayVal = f.scheduledTimeOfDay || f.requestedPickup;
  const scheduledTime =
    f.scheduledDate && scheduledTimeOfDayVal
      ? `${f.scheduledDate}T${scheduledTimeOfDayVal}:00`
      : trip?.scheduledTime || trip?.serviceDate;
  const patch: Record<string, any> = {
    scheduledDate: f.scheduledDate,
    serviceDate: f.scheduledDate,
    scheduledTime,
    requestedPickup: to12h(scheduledTimeOfDayVal),
    pickupTime: to12h(scheduledTimeOfDayVal),
    appointmentTime: to12h(f.appointmentTime),
    returnTime: f.returnTime ? to12h(f.returnTime) : undefined,
    type: f.type,
    tripType: f.type === "round-trip" ? "round-trip" : "one-way",
    reason: f.reason,
    tripReason: f.reason,
    source: f.source,
    programContext: f.source,
    pickup: f.pickup,
    pickupLocation: f.pickup,
    stops: f.stops.map((s) => s.trim()).filter(Boolean),
    stopAddress: f.stops.map((s) => s.trim()).filter(Boolean),
    dropoff: f.dropoff,
    dropOffLocation: f.dropoff,
    // QA round 8 (P0): the API takes the mobility id. The form used to change
    // only the name ("Wheelchair"), which the request builder drops, so the
    // save said "updated" and kept Ambulatory. The id is what is compared/sent.
    mobilityId: f.mobilityId,
    mobilityRequirements: f.mobilityId,
    passengers: Number(f.passengers) || 1,
    passengerSeats: Number(f.passengers) || 1,
    notes: f.notes,
    tripNote: f.notes,
    privateNotes: f.privateNotes,
    internalPrivateNote: f.privateNotes,
    // QA round 8 (P0): phone, age and escort are not trip data (phone and
    // date of birth are on the rider's profile; a trip has no escort field),
    // so the panel shows them read-only and never sends them.
  };
  // Round-trip return leg: no appointment of its own; a Will Call keeps
  // "WILL CALL" until dispatch gives it a real time (that activates it).
  if (trip?.legRole === "return") {
    delete patch.appointmentTime;
    delete patch.returnTime;
    const t = String(patch.pickupTime || "");
    if (!/\d/.test(t)) {
      delete patch.pickupTime;
      delete patch.requestedPickup;
    }
  }
  // A required field the trip never had (older trips) is left out, not sent empty.
  for (const k of ["appointmentTime", "tripReason", "reason", "pickupTime", "requestedPickup"]) {
    if (k in patch && !String(patch[k] ?? "").trim()) delete patch[k];
  }
  if (trip?.legRole) {
    // A leg is one trip; it is not turned back into a round trip.
    delete patch.type;
    delete patch.tripType;
  }
  return patch;
};
