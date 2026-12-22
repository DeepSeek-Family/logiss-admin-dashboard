/**
 * One colour map for trip statuses (QA 12/22 round 5 #14). TripStatusBadge and
 * every legend / colour stripe that stands for a status read it, so a legend
 * cannot say red while the badge is green.
 */
export type TripStatusStyle = { variant: string; label: string; dot?: boolean };

export const TRIP_STATUS_CONFIG: Record<string, TripStatusStyle> = {
  pending: { variant: "warning", label: "Pending" },
  pending_review: { variant: "warning", label: "Pending Review" },
  assigned: { variant: "primary", label: "Assigned" },
  confirmed: { variant: "primary", label: "Confirmed" },
  dispatched: { variant: "solid_primary", label: "Dispatched", dot: true },
  en_route: { variant: "solid_primary", label: "En Route", dot: true },
  arrived: { variant: "warning", label: "Arrived" },
  in_trip: { variant: "solid_accent", label: "In Trip", dot: true },
  in_progress: { variant: "solid_accent", label: "In Progress", dot: true },
  "in-progress": { variant: "solid_accent", label: "In Progress", dot: true },
  // Spellings the server also stores (bookingStatus enum).
  "trip-started": { variant: "solid_accent", label: "In Progress", dot: true },
  completed: { variant: "accent", label: "Completed" },
  "trip-completed": { variant: "accent", label: "Completed" },
  cancelled: { variant: "neutral", label: "Cancelled" },
  no_show: { variant: "urgent", label: "No Show" },
  "no-show": { variant: "urgent", label: "No Show" },
};

export const tripStatusStyle = (status: string): TripStatusStyle =>
  TRIP_STATUS_CONFIG[status] || { variant: "neutral", label: status };

/** Badge variant → a small colour swatch (legend square, timeline stripe). */
const SWATCH_BY_VARIANT: Record<string, string> = {
  primary: "bg-primary/40",
  solid_primary: "bg-primary",
  accent: "bg-accent/40",
  solid_accent: "bg-accent",
  warning: "bg-warning/40",
  solid_warning: "bg-warning",
  urgent: "bg-urgent/40",
  solid_urgent: "bg-urgent",
  neutral: "bg-ink-4/40",
};

/** Swatch class in the same colour as the status badge. */
export const tripStatusSwatch = (status: string): string =>
  SWATCH_BY_VARIANT[tripStatusStyle(status).variant] || SWATCH_BY_VARIANT.neutral;
