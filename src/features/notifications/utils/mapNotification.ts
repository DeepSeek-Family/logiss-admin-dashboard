import {
  AlertTriangle,
  CalendarClock,
  CreditCard,
  FileCheck,
  Megaphone,
  PhoneCall,
  Truck,
  XCircle,
  type LucideIcon,
} from "lucide-react";
import type { INotificationItem } from "@/redux/api/notificationsApi";

type EventStyle = {
  category: string;
  icon: LucideIcon;
  color: string;
  bg: string;
  type: "critical" | "warning" | "success" | "info";
};

const DEFAULT_STYLE: EventStyle = {
  category: "",
  icon: Megaphone,
  color: "text-primary",
  bg: "bg-primary-light",
  type: "info",
};

/** Badge, icon and urgency per backend event (notification.interface.ts). */
const EVENT_STYLE: Record<string, Partial<EventStyle>> = {
  "booking.created": { category: "New booking", icon: CalendarClock },
  "booking.cancelled": {
    category: "Booking cancelled",
    icon: XCircle,
    color: "text-urgent",
    bg: "bg-urgent/10",
    type: "warning",
  },
  "booking.will_call": { category: "Will-call", icon: PhoneCall, type: "warning" },
  // Notification Management trip events (they replaced the booking.* notices above).
  "trip.requested": { category: "New booking", icon: CalendarClock },
  "trip.pending_review": { category: "New booking", icon: CalendarClock },
  "trip.same_day_requested": { category: "New booking", icon: CalendarClock, type: "warning" },
  "trip.series_confirmed": { category: "New booking", icon: CalendarClock },
  "trip.round_trip_confirmed": { category: "New booking", icon: CalendarClock },
  "trip.cancelled_by_rider": { category: "Booking cancelled", icon: XCircle, color: "text-urgent", bg: "bg-urgent/10", type: "warning" },
  "trip.cancelled_by_staff": { category: "Booking cancelled", icon: XCircle, color: "text-urgent", bg: "bg-urgent/10", type: "warning" },
  "trip.no_show": { category: "No-show", icon: XCircle, color: "text-urgent", bg: "bg-urgent/10", type: "warning" },
  "trip.will_call_requested": { category: "Will-call", icon: PhoneCall, type: "warning" },
  "trip.will_call_pending": { category: "Will-call", icon: PhoneCall },
  "trip.will_call_activated": { category: "Will-call", icon: PhoneCall },
  "trip.will_call_limit": { category: "Will-call", icon: PhoneCall, type: "warning" },
  "driver_application.submitted": { category: "Driver application", icon: FileCheck },
  "driver.status": { category: "Driver status", icon: Truck },
  "payment.received": {
    category: "Payment",
    icon: CreditCard,
    color: "text-accent",
    bg: "bg-accent/10",
    type: "success",
  },
  "payment.failed": {
    category: "Payment failed",
    icon: CreditCard,
    color: "text-urgent",
    bg: "bg-urgent/10",
    type: "critical",
  },
  "operational.alert": { category: "Alert", icon: AlertTriangle, type: "warning" },
  broadcast: { category: "Broadcast", icon: Megaphone },
};

/** Only in-app paths: a stored link must never send staff to another site. */
export const safeLink = (link?: string) =>
  typeof link === "string" && link.startsWith("/") && !link.startsWith("//") ? link : null;

export const mapApiNotification = (n: INotificationItem) => {
  const style = { ...DEFAULT_STYLE, ...(n.event ? EVENT_STYLE[n.event] : undefined) };
  const link = safeLink(n.link);
  // Older rows (before event/link were stored) only have the text.
  const title = n.description ? n.text || n.title || "" : n.title || "";
  const message = n.description || n.message || n.text || "";
  // QA 2026-12-19: a resolved alert (trip cancelled / finished) is history,
  // no longer urgent or waiting for an acknowledgement.
  const resolvedAt = n.resolvedAt ?? null;
  const urgent = n.urgency === "urgent" && !resolvedAt;
  return {
    id: n._id,
    type: urgent ? ("critical" as const) : style.type,
    urgent,
    acknowledgedAt: n.acknowledgedAt ?? null,
    resolvedAt,
    resolvedReason: n.resolvedReason || "",
    /** QA-14: urgent / must-acknowledge notices show "Acknowledge" until done. */
    needsAck: (urgent || Boolean(n.ackRequired)) && !n.acknowledgedAt && !resolvedAt,
    read: Boolean(n.read),
    icon: style.icon,
    color: style.color,
    bg: style.bg,
    category: style.category || n.category || "",
    title,
    message,
    time: n.createdAt || new Date().toISOString(),
    link,
    action: link ? "Open" : null,
  };
};

export type MappedNotification = ReturnType<typeof mapApiNotification>;
