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
