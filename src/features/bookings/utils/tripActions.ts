/**
 * QA round 3 (2026-12-22): pure rules for trip actions shared by Bookings and
 * Trip History — the status confirm dialog, the no-show request, the one toast
 * title per action, and the required-field checks before a save.
 */
import { ASSIGN_REASON_LABEL, warningsNeedReason } from "./assignWarnings";
import { cancelOrDeclinePayload, statusLabel, CANCEL_NOTE_MAX, toApiTime } from "./helpers";

/** Server max for `noShowReason` (booking.validation.ts). */
export const NO_SHOW_REASON_MAX = 500;

/** "no_show" (dashboard), "no-show" (server) or the dialog's "Rider No-Show". */
export const isNoShowStatus = (status: unknown): boolean =>
  /^no[-_ ]?show$/i.test(String(status ?? "").trim());

const isNoShowReason = (reason: unknown): boolean => /no[-_ ]?show/i.test(String(reason ?? ""));

/**
 * Body for the Cancel Booking dialog. "Rider No-Show" marks the trip as a
 * no-show (`bookingStatus: "no-show"` + the required `noShowReason`), so the
 * server applies the no-show charge and keeps the status No Show (R3-4: it was
 * sent as a plain cancel). Any other reason is a cancel / decline as before.
 */
export const cancelDialogPayload = (
  trip: Record<string, any> | null | undefined,
  reason?: string,
  note?: string,
): Record<string, any> => {
  if (!isNoShowReason(reason)) return cancelOrDeclinePayload(trip, reason, note);
  const cleanNote = typeof note === "string" ? note.trim().slice(0, CANCEL_NOTE_MAX) : "";
  return {
    bookingStatus: "no-show",
    noShowReason: String(reason).trim().slice(0, NO_SHOW_REASON_MAX),
    ...(cleanNote ? { note: cleanNote } : {}),
  };
};

/**
 * Adds the reason typed in the status confirm dialog to the request, in the
 * field the server reads for that status. A no-show without a reason is
 * refused by the server ("A reason is required to mark a trip as no-show.").
 */
export const withStatusReason = (
  payload: Record<string, any>,
  reason?: string | null,
): Record<string, any> => {
  const clean = typeof reason === "string" ? reason.trim().slice(0, NO_SHOW_REASON_MAX) : "";
  if (!clean) return payload;
  if (payload.bookingStatus === "cancelled") return { ...payload, cancellationReason: clean };
  if (payload.bookingStatus === "no-show") return { ...payload, noShowReason: clean };
  return { ...payload, reason: clean };
};

/**
 * The "Confirm Driver Assignment" dialog. QA 23 Dec 2026: the conflict warning
 * came only after the save, so everything known is listed here first.
 */
export const driverAssignConfirm = (input: {
  ref: string;
  noun: "Booking" | "Trip";
  driverName?: string;
  previousDriverName?: string;
  warnings: readonly string[];
  /** The server's own answer; without it the warnings decide. */
  needsReason?: boolean;
}): Omit<StatusConfirm, "variant"> & { variant: "primary" | "warning" } => {
  const { ref, noun, driverName, previousDriverName, warnings } = input;
  const base = { title: "Confirm Driver Assignment", reasonRequired: false } as const;
  if (!driverName) {
    return {
      ...base,
      message: `Remove ${previousDriverName || "the driver"} from ${noun} ${ref}?`,
      confirmText: "Unassign Driver",
      variant: "primary",
    };
  }
  const question = previousDriverName
    ? `Change the driver of ${noun} ${ref} from ${previousDriverName} to ${driverName}?`
    : `Assign ${driverName} to ${noun} ${ref}?`;
  return {
    ...base,
    message: warnings.length ? `${question} Check first: ${warnings.join(" ")}` : question,
    confirmText: warnings.length ? "Assign Anyway" : "Assign Driver",
    variant: warnings.length ? "warning" : "primary",
    ...(input.needsReason || warningsNeedReason(warnings)
      ? { reasonLabel: ASSIGN_REASON_LABEL, reasonRequired: true }
      : {}),
  };
};

export type StatusConfirm = {
  title: string;
  message: string;
  confirmText: string;
  variant: "urgent" | "warning";
  /** Set only for a no-show that has no reason yet: the dialog shows a required box. */
  reasonLabel?: string;
  reasonRequired: boolean;
};

/**
 * The "Confirm Status Change" dialog (Bookings table and Trip History). The
 * status is shown by its label ("No Show", never "no_show"), and a no-show
 * asks for the reason the server requires (R3-3, R3-9).
 */
export const statusChangeConfirm = (input: {
  ref: string;
  status: unknown;
  noun?: "Booking" | "Trip";
  /** A reason the patch already carries (the cancel dialog asked for it). */
  givenReason?: string | null;
  /** The trip has a driver and is Assigned: Confirmed takes the driver off. */
  removesDriver?: boolean;
}): StatusConfirm => {
  const key = String(input.status ?? "").toLowerCase();
  if (input.removesDriver && key === "confirmed") {
    return {
      title: "Remove Driver?",
      message: `Moving ${input.noun ?? "Booking"} ${input.ref} back to "Confirmed" removes its driver and vehicle. The driver is told.`,
      confirmText: "Remove Driver",
      variant: "warning",
      reasonLabel: undefined,
      reasonRequired: false,
    };
  }
  const noShow = isNoShowStatus(key);
  const needsReason = noShow && !String(input.givenReason ?? "").trim();
  return {
    title: "Confirm Status Change",
    message: `Change the status of ${input.noun ?? "Booking"} ${input.ref} to "${statusLabel(key)}"?`,
    confirmText: noShow ? "Mark as No-Show" : "Update Status",
    variant: noShow || key === "cancelled" || key === "rejected" ? "urgent" : "warning",
    reasonLabel: needsReason ? "No-show reason" : undefined,
    reasonRequired: needsReason,
  };
};

/**
 * First line of the one result toast of a trip action; always names the trip
 * (R3-8: Trip History said "Driver assigned" / "Trip updated successfully").
 */
export const tripActionTitle = (input: {
  ref: string;
  /** Status sent to the server (`bookingStatus`) or the dashboard word. */
  status?: unknown;
  /** The cancel was a decline of a trip still waiting for approval. */
  declined?: boolean;
  driver?: "assigned" | "unassigned";
  /** The action changed the status (dropdown), not only details. */
  statusChanged?: boolean;
  /** Moved back to Pending Review and the server took the driver off (#8). */
  driverCleared?: boolean;
}): string => {
  const { ref } = input;
  const s = String(input.status ?? "").toLowerCase();
  if (isNoShowStatus(s)) return `${ref} marked as no-show`;
  if (s === "cancelled" || s === "rejected") return `${ref} ${input.declined || s === "rejected" ? "declined" : "cancelled"}`;
  if (s === "completed") return `${ref} completed. Prior status kept in audit.`;
  if (input.driverCleared && s === "confirmed") return `Driver unassigned from ${ref}`;
  if (input.driverCleared) return `${ref} moved to Pending Review — driver unassigned`;
  if (input.driver === "assigned") return `Driver assigned to ${ref}`;
  if (input.driver === "unassigned") return `Driver unassigned from ${ref}`;
  if (input.statusChanged && s) return `${ref} status changed to ${statusLabel(s)}`;
  return `${ref} updated`;
};

/**
 * Error line of a trip action's one toast, naming the trip (QA 23 Dec 2026:
 * "This driver is off duty and the pickup is less than 2 hours away…" had no
 * trip number). "#LOGISS-29BA43: <message>"; a message that already names the
 * trip is kept as it is.
 */
export const tripErrorTitle = (ref: string, message: string): string => {
  const text = String(message ?? "").trim();
  const bare = String(ref ?? "").trim().replace(/^#/, "");
  if (!bare) return text;
  if (text.toUpperCase().includes(bare.toUpperCase())) return text;
  return `#${bare}: ${text}`;
};

const blank = (v: unknown) => v == null || String(v).trim() === "";

/** Patch keys of fields the server requires on a booking, with the sentence shown. */
const REQUIRED_PATCH_FIELDS: readonly { keys: readonly string[]; message: string }[] = [
  { keys: ["serviceDate", "scheduledDate"], message: "Service date is required." },
  { keys: ["pickupTime", "requestedPickup"], message: "Pickup time is required." },
  { keys: ["appointmentTime"], message: "Appointment time is required." },
  { keys: ["tripReason"], message: "Trip reason is required." },
];

/**
 * A patch that tries to empty a required field (R3-5). The request mapper
 * drops empty values, so such a save changed nothing while the toast said
 * "updated". Returns the sentence to show, or null when the patch is fine.
 */
export const requiredFieldError = (patch: Record<string, any> | null | undefined): string | null => {
  if (!patch) return null;
  for (const field of REQUIRED_PATCH_FIELDS) {
    const present = field.keys.filter((k) => k in patch);
    if (present.length && present.every((k) => blank(patch[k]))) return field.message;
  }
  return null;
};

/** "07:35 AM" / "7:35" / "19:05" -> minutes from midnight, else null. */
const clockMinutes = (value: unknown): number | null => {
  const t = toApiTime(String(value ?? "").trim());
  const m = /^(\d{2}):(\d{2}) (AM|PM)$/.exec(t);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 1 || h > 12 || min > 59) return null;
  return ((h % 12) + (m[3] === "PM" ? 12 : 0)) * 60 + min;
};

const clock12 = (minutes: number) =>
  `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, "0")} ${minutes >= 720 ? "PM" : "AM"}`;

/**
 * QA 23 Dec 2026 round 8 (P2): an edit (panel or table, open trip or closed
 * correction) keeps the new-booking rule: pickup before the appointment
 * (BookingForm: validateServiceScheduleTimes; server: pickupAppointmentError).
 * LOGISS-E4A056 was saved with pickup 7:35 AM, appointment 6:45 AM.
 *
 * Checked on the trip as it will be saved (patch over the trip), only when the
 * patch changes a time. A return leg has no appointment and a Will Call /
 * unreadable time is not compared (same as the server). Returns the sentence
 * (the caller adds the trip number), or null.
 */
export const pickupOrderError = (
  patch: Record<string, any> | null | undefined,
  trip: Record<string, any> | null | undefined,
): string | null => {
  if (!patch || trip?.legRole === "return") return null;
  const patchPickup = patch.pickupTime ?? patch.requestedPickup ?? patch.scheduledTimeOfDay;
  const patchAppt = patch.appointmentTime;
  if (blank(patchPickup) && blank(patchAppt)) return null;
  const savedPickup = clockMinutes(trip?.pickupTime ?? trip?.requestedPickup);
  const savedAppt = clockMinutes(trip?.appointmentTime);
  const pickup = blank(patchPickup) ? savedPickup : clockMinutes(patchPickup);
  const appt = blank(patchAppt) ? savedAppt : clockMinutes(patchAppt);
  if (pickup == null || appt == null || pickup < appt) return null;
  // Times re-sent as saved (an older trip's data) never block another edit.
  if (pickup === savedPickup && appt === savedAppt) return null;
  return `Pickup time ${clock12(pickup)} must be before the appointment time ${clock12(appt)}.`;
};

export type EditDetailsForm = {
  scheduledDate?: string;
  requestedPickup?: string;
  appointmentTime?: string;
  reason?: string;
  pickup?: string;
  dropoff?: string;
};

export type EditDetailsErrors = Partial<Record<keyof EditDetailsForm, string>>;

/**
 * Edit Details: required fields that are empty. `saved` is the form built from
 * the trip as saved — a field the trip never had (older trips without an
 * appointment, a Will Call return without a pickup time) is not demanded, but
 * a saved value can never be cleared. Pickup time is always required unless
 * `pickupOptional` (a return leg still on Will Call, which has no time yet).
 */
export const editDetailsErrors = (
  form: EditDetailsForm,
  saved: EditDetailsForm,
  opts: { pickupOptional?: boolean; appointmentOptional?: boolean } = {},
): EditDetailsErrors => {
  const errors: EditDetailsErrors = {};
  if (blank(form.scheduledDate)) errors.scheduledDate = "Service date is required.";
  if (blank(form.requestedPickup) && !opts.pickupOptional)
    errors.requestedPickup = "Pickup time is required.";
  if (blank(form.appointmentTime) && !opts.appointmentOptional && !blank(saved.appointmentTime))
    errors.appointmentTime = "Appointment time is required.";
  if (blank(form.reason) && !blank(saved.reason)) errors.reason = "Trip reason is required.";
  if (blank(form.pickup) && !blank(saved.pickup)) errors.pickup = "Pickup address is required.";
  if (blank(form.dropoff) && !blank(saved.dropoff)) errors.dropoff = "Drop-off address is required.";
  return errors;
};

/** One sentence for the one error toast ("Pickup time is required."). */
export const editDetailsErrorText = (errors: EditDetailsErrors): string =>
  Array.from(new Set(Object.values(errors).filter(Boolean))).join(" ");

/**
 * QA 12/22 round 5 #17: a closed trip (cancelled, declined, no-show,
 * completed) is not waiting for a driver, so its details panel offers no
 * "Assign Driver". Accepts the dashboard ("no_show") and server ("no-show",
 * "trip-completed") status names; a decline is `isApproved: "rejected"`.
 */
export const canOfferAssignDriver = (
  trip: { status?: unknown; rawStatus?: unknown; isApproved?: unknown } | null | undefined,
): boolean => {
  if (!trip) return false;
  if (String(trip.isApproved ?? "") === "rejected") return false;
  const closed = (s: unknown) => {
    const v = String(s ?? "").trim().toLowerCase();
    return (
      isNoShowStatus(v) ||
      ["cancelled", "canceled", "declined", "rejected", "completed", "trip-completed", "trip_completed"].includes(v)
    );
  };
  return !closed(trip.status) && !closed(trip.rawStatus);
};

/**
 * "Complete manually" (manual perform) is offered for a cancelled or no-show
 * trip, but never for a declined one: it was never approved, so there is no
 * trip to perform (QA 12/22 round 5, #17). Hidden on completed trips.
 *
 * QA 23 Dec retest: it was missing on every no-show trip. Trips keep the
 * server's status word ("no-show"), and only "no_show" was accepted.
 */
export const canOfferManualComplete = (
  trip: { status?: unknown; rawStatus?: unknown; isApproved?: unknown } | null | undefined,
): boolean => {
  if (!trip) return false;
  if (String(trip.isApproved ?? "") === "rejected") return false;
  const raw = String(trip.rawStatus ?? "").trim().toLowerCase();
  if (raw === "declined" || raw === "rejected") return false;
  // The server's status first; the dashboard one can be a display word.
  const s = String(raw || trip.status || "").trim().toLowerCase();
  return isNoShowStatus(s) || s === "cancelled" || s === "canceled";
};

const idText = (v: unknown): string =>
  v && typeof v === "object"
    ? String((v as { _id?: unknown; id?: unknown })._id ?? (v as { id?: unknown }).id ?? "")
    : String(v ?? "");

/**
 * QA 12/22 round 5 #8 (product decision): the server unassigns the driver
 * when staff move a trip back to Pending Review. True when this save did
 * that: the trip had a driver, the request set status "pending" without
 * naming a driver, and the saved trip (server response) has none.
 */
export const driverClearedByPendingReview = (input: {
  hadDriver: boolean;
  payload: Record<string, any> | null | undefined;
  response: unknown;
}): boolean => {
  const { hadDriver, payload, response } = input;
  if (!hadDriver || !payload) return false;
  // QA 23 Dec 2026 (P0): Assigned -> Confirmed takes the driver off as well.
  if (!["pending", "confirmed"].includes(String(payload.bookingStatus ?? "").toLowerCase()))
    return false;
  if (payload.driverId !== undefined) return false;
  const saved = (response as { data?: Record<string, unknown> } | null | undefined)?.data;
  if (!saved || typeof saved !== "object") return false;
  return !idText(saved.driverId).trim();
};

/**
 * QA 23 Dec retest (P3): the Bookings drivers list was loaded only on the
 * Ready to Assign tab (or for a trip opened from a notification), so Edit >
 * Fleet & Driver on a Pending Review trip offered only "Unassigned". The
 * panel does allow a driver there (it approves and assigns the trip, like
 * Trip History), so the list is also loaded while a trip is being edited.
 */
export const bookingsNeedDriverList = (input: {
  activeTab: string;
  linkedBookingId?: string | null;
  editTripId?: string | null;
}): boolean => input.activeTab === "confirmed" || Boolean(input.linkedBookingId) || Boolean(input.editTripId);

/** Cancel dialog: what stays active after cancelling this one trip. */
export const stillOpenLines = (
  related:
    | {
        linkedLeg?: {
          tripNumber: string;
          legRole?: string | null;
          serviceDate?: string | null;
          pickupTime?: string | null;
        } | null;
        seriesOpenCount?: number;
      }
    | null
    | undefined,
): string[] => {
  const lines: string[] = [];
  const leg = related?.linkedLeg;
  if (leg) {
    const when = [leg.serviceDate, leg.pickupTime].filter(Boolean).join(", ");
    lines.push(
      `The linked ${leg.legRole === "outbound" ? "outbound" : "return"} trip ${leg.tripNumber}${when ? ` (${when})` : ""} stays active. Cancel it separately if it is not needed.`,
    );
  }
  const n = Number(related?.seriesOpenCount) || 0;
  if (n > 0) {
    lines.push(`${n} other ${n === 1 ? "trip" : "trips"} of this recurring booking ${n === 1 ? "stays" : "stay"} active.`);
  }
  return lines;
};
