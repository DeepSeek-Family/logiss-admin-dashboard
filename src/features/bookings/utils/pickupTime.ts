/**
 * Pickup time in the booking form: the server suggests one from the appointment
 * time, and staff may type their own. QA round 6 #3: a typed time was replaced
 * when a suggestion requested BEFORE the user typed arrived afterwards (the
 * request's callback still saw "not edited"). The tracker is read when the
 * suggestion arrives, not when it was requested.
 */
export type PickupTimeTracker = {
  /** The user typed/chose a time in the pickup field. Returns whether it counts as manual. */
  typed: (value: string, suggested24?: string) => boolean;
  /** "Use suggested" was clicked, or the form was reset. */
  followSuggestion: () => void;
  isManual: () => boolean;
};

export const createPickupTimeTracker = (): PickupTimeTracker => {
  let manual = false;
  return {
    typed(value, suggested24) {
      // Cleared, or typed exactly the suggestion → it follows the suggestion again.
      manual = Boolean(value) && value !== suggested24;
      return manual;
    },
    followSuggestion() {
      manual = false;
    },
    isManual: () => manual,
  };
};

/** The pickup time to keep when a suggestion arrives: a typed time is never replaced. */
export const pickupAfterSuggestion = (
  current: string,
  suggested24: string,
  editedManually: boolean,
): string => (editedManually && current ? current : suggested24);

const minutesOf = (hhmm: string): number | null => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm ?? "").trim());
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
};

/**
 * Latest moment to book for the pickup time in the form (QA-04, D71-72). The
 * server sends it for the suggested pickup; a typed time moves it along.
 */
export const bookByFor = (
  suggestion: {
    pickupTime24: string;
    latestBookingAt: string | null;
    minimumNoticeHours: number;
  } | null,
  pickup24: string,
  timeZone: string,
  now = Date.now(),
): { label: string; missed: boolean } | null => {
  if (!suggestion || suggestion.minimumNoticeHours <= 0) return null;
  const base = Date.parse(suggestion.latestBookingAt ?? "");
  const suggested = minutesOf(suggestion.pickupTime24);
  const chosen = minutesOf(pickup24) ?? suggested;
  if (!Number.isFinite(base) || suggested == null || chosen == null) return null;
  const at = base + (chosen - suggested) * 60_000;
  return {
    label: new Intl.DateTimeFormat("en-US", {
      timeZone,
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(at)),
    missed: now > at,
  };
};
