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
  "ops.daily_summary": { category: "Daily summary", icon: CalendarClock },
  "ops.unresolved_trips": { category: "Unresolved trips", icon: AlertTriangle, type: "warning" },
  "system.escalation": { category: "Escalation", icon: AlertTriangle, type: "warning" },
};

/** Only in-app paths: a stored link must never send staff to another site. */
export const safeLink = (link?: string) =>
  typeof link === "string" && link.startsWith("/") && !link.startsWith("//") ? link : null;

/**
 * Where a notice leads. One that points at the notification list itself opens
 * nothing. Daily summary / unresolved trips notices saved before the day page
 * existed get it from the date in their title.
 */
export const noticeLink = (
  n: Pick<INotificationItem, "event" | "link" | "text" | "title">,
): string | null => {
  const link = safeLink(n.link);
  if (link?.startsWith("/day-summary")) return link;
  if (n.event === "ops.daily_summary" || n.event === "ops.unresolved_trips") {
    const m = /\b(\d{2})\/(\d{2})\/(\d{4})\b/.exec(`${n.title ?? ""} ${n.text ?? ""}`);
    if (m) return `/day-summary?date=${m[3]}-${m[1]}-${m[2]}`;
  }
  return link && link.split("?")[0].replace(/\/$/, "") !== "/notifications" ? link : null;
};

const personName = (value: unknown): string => {
  if (!value || typeof value !== "object") return "";
  const p = value as { firstName?: string; lastName?: string };
  return [p.firstName, p.lastName].filter(Boolean).join(" ").trim();
};

export const mapApiNotification = (n: INotificationItem) => {
  const style = { ...DEFAULT_STYLE, ...(n.event ? EVENT_STYLE[n.event] : undefined) };
  const link = noticeLink(n);
  // Older rows (before event/link were stored) only have the text.
  const savedTitle = n.description ? n.text || n.title || "" : n.title || "";
  const message = n.description || n.message || n.text || "";
  // QA 2026-12-19: a resolved alert (trip cancelled / finished) is history,
  // no longer urgent or waiting for an acknowledgement.
  const resolvedAt = n.resolvedAt ?? null;
  const acknowledgedAt = n.acknowledgedAt ?? null;
  // QA 25 Dec 2026: an acknowledged notice is handled: no longer "Urgent", and
  // its escalation no longer says "Not acknowledged".
  const handled = Boolean(resolvedAt || acknowledgedAt);
  const urgent = n.urgency === "urgent" && !handled;
  const title =
    handled && n.event === "system.escalation"
      ? savedTitle.replace(/^Not acknowledged:/, acknowledgedAt ? "Acknowledged late:" : "Closed:")
      : savedTitle;
  return {
    id: n._id,
    type: urgent ? ("critical" as const) : handled ? ("info" as const) : style.type,
    urgent,
    acknowledgedAt,
    acknowledgedBy: personName(n.acknowledgedBy),
    resolvedAt,
    resolvedReason: n.resolvedReason || "",
    /** QA-14: urgent / must-acknowledge notices show "Acknowledge" until done. */
    needsAck: (urgent || Boolean(n.ackRequired)) && !handled,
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
