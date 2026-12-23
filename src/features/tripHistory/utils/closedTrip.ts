/**
 * Client decision 23 Dec 2026 (closed trips): "Regular dispatchers should
 * only be permitted to edit notes. However, authorized administrators should
 * retain the ability to make necessary corrections ... subject to a mandatory
 * reason and a complete audit trail."
 *
 * Same rule as the server (booking.closedTrip.ts), which enforces it:
 * - Closed = completed, cancelled, no-show, or declined (isApproved "rejected").
 * - Dispatcher: Instructions for Driver + Internal Private Notes only.
 * - Super admin: every field; a change other than the notes needs a reason
 *   (`correctionReason`, at least 5 characters) that goes on the audit trail.
 */

export const CORRECTION_REASON_MIN = 5;

/** Roles that may correct a closed trip (server: USER_ROLES.SUPER_ADMIN). */
export const CORRECTION_ROLES: readonly string[] = ["SUPER_ADMIN"];

const CLOSED_STATUSES = new Set(["completed", "cancelled", "no-show", "declined", "rejected"]);

/** Patch keys (dashboard + API names) of the two notes. */
const NOTE_PATCH_KEYS = new Set(["notes", "tripNote", "privateNotes", "internalPrivateNote"]);

const statusWord = (v: unknown) => String(v ?? "").trim().toLowerCase().replace(/_/g, "-");

type TripLike = {
  status?: unknown;
  rawStatus?: unknown;
  bookingStatus?: unknown;
  isApproved?: unknown;
};

export const isClosedTrip = (trip: TripLike | null | undefined): boolean => {
  if (!trip) return false;
  if (trip.isApproved === "rejected") return true;
  // The server's status first: the dashboard one can be a display word.
  const raw = trip.rawStatus ?? trip.bookingStatus;
  return CLOSED_STATUSES.has(statusWord(raw != null && raw !== "" ? raw : trip.status));
};

/** open = no limit; notes = dispatcher on a closed trip; correction = admin on a closed trip. */
export type ClosedTripEditMode = "open" | "notes" | "correction";

export const closedTripEditMode = (
  trip: TripLike | null | undefined,
  role: string | null | undefined,
): ClosedTripEditMode => {
  if (!isClosedTrip(trip)) return "open";
  return CORRECTION_ROLES.includes(String(role ?? "").toUpperCase()) ? "correction" : "notes";
};

/** A change to anything other than the notes (patch keys). */
export const touchesMoreThanNotes = (keys: Iterable<string>): boolean => {
  for (const k of keys) if (!NOTE_PATCH_KEYS.has(k)) return true;
  return false;
};

/** The reason is needed and not long enough yet. */
export const correctionReasonMissing = (
  mode: ClosedTripEditMode,
  changedKeys: Iterable<string>,
  reason: string,
): boolean =>
  mode === "correction" &&
  touchesMoreThanNotes(changedKeys) &&
  reason.trim().length < CORRECTION_REASON_MIN;

/**
 * The Edit Details patch for a closed trip: a dispatcher's keeps only the
 * notes; an admin's correction carries `correctionReason`.
 */
export const closedTripPatch = (
  patch: Record<string, any>,
  mode: ClosedTripEditMode,
  reason: string,
): { patch: Record<string, any>; reasonMissing: boolean } => {
  if (mode === "open") return { patch, reasonMissing: false };
  if (mode === "notes") {
    const notesOnly: Record<string, any> = {};
    for (const [k, v] of Object.entries(patch)) if (NOTE_PATCH_KEYS.has(k)) notesOnly[k] = v;
    return { patch: notesOnly, reasonMissing: false };
  }
  if (!touchesMoreThanNotes(Object.keys(patch))) return { patch, reasonMissing: false };
  const clean = reason.trim();
  return {
    patch: { ...patch, correctionReason: clean },
    reasonMissing: clean.length < CORRECTION_REASON_MIN,
  };
};

/**
 * QA 23 Dec 2026 round 7 (P0): the note under Billing while editing. A closed
 * trip's fare is final on the server (a correction never re-prices it), so
 * the form must not say "recalculated on save" there.
 */
export const fareNoteWhileEditing = (trip: TripLike | null | undefined): string =>
  isClosedTrip(trip)
    ? "This trip is closed: its fare and payment stay as they are when you save a correction."
    : "Fare is set by the funding source contract and recalculated on save.";

/**
 * QA 23 Dec retest (VERIFY): the Trip History table's inline times, status
 * and driver are read-only on a closed trip, for every role. A dispatcher may
 * only edit the notes (the inline note cells stay editable); an admin
 * corrects the trip in its panel, which asks for the reason. The server
 * refuses the same requests anyway (403 / 400 with the trip number).
 * Returns the hover text, or null when the inline editors are open.
 */
export const closedInlineLock = (
  trip: (TripLike & { id?: unknown; _id?: unknown }) | null | undefined,
  ref: string,
): string | null =>
  isClosedTrip(trip)
    ? `${ref} is closed. Open the trip to correct it (administrators, with a reason). Notes stay editable here.`
    : null;
