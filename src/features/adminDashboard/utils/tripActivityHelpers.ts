import { Car, CheckCircle2, MapPin, UserCheck, type LucideIcon } from "lucide-react";
import type { TripActivity, TripActivityType } from "@/redux/api/tripActivityApi";

type ActivityMeta = {
  label: string;
  icon: LucideIcon;
  /** Badge variant (see shared Badge). */
  variant: string;
  /** Icon circle colours. */
  tone: string;
};

export const TRIP_ACTIVITY_META: Record<TripActivityType, ActivityMeta> = {
  on_the_way_to_pickup: {
    label: "On the way to pick up",
    icon: Car,
    variant: "primary",
    tone: "bg-primary-tint text-primary",
  },
  driver_arrived: {
    label: "Driver arrived",
    icon: MapPin,
    variant: "warning",
    tone: "bg-warning-light text-warning",
  },
  passenger_onboard: {
    label: "Passenger onboard",
    icon: UserCheck,
    variant: "solid_accent",
    tone: "bg-accent/10 text-accent",
  },
  passenger_dropped_off: {
    label: "Trip complete · Passenger dropped off",
    icon: CheckCircle2,
    variant: "accent",
    tone: "bg-accent text-white",
  },
};

export const TRIP_ACTIVITY_TYPES = Object.keys(TRIP_ACTIVITY_META) as TripActivityType[];

export const tripActivityMeta = (type: string): ActivityMeta =>
  TRIP_ACTIVITY_META[type as TripActivityType] ?? {
    label: type,
    icon: Car,
    variant: "neutral",
    tone: "bg-bg text-ink-4",
  };

/** "Driver John Doe · Passenger Jane Roe". */
export const tripActivityPeople = (a: TripActivity): string =>
  [
    `Driver: ${a.driverName || "—"}`,
    `Passenger: ${a.riderName || "—"}`,
  ].join(" · ");

export const formatActivityTime = (iso?: string): string => {
  if (!iso) return "—";
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleString(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
};
