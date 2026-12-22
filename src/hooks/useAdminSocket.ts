import { useEffect, useRef } from "react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { baseApi } from "@/redux/baseApi";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { env } from "@/config/env";
import { notifyApi } from "@/redux/api/notifyApi";
import { showUrgentToast } from "@/features/notifications/components/UrgentToast";
import { getUserFacingApiError } from "@/utils/apiError";

/** Same name as ADMIN_NOTIFICATION_EVENT in the backend's notificationsHelper. */
const ADMIN_NOTIFICATION_EVENT = "admin:notification";

export type AdminNotificationEvent = {
  _id: string;
  text: string;
  description?: string;
  referenceId?: string;
  screen?: string;
  /** e.g. "payment-paid" | "payment-failed" */
  kind?: string;
  bookingId?: string;
  amount?: number | null;
  /** e.g. "booking.created" (see the backend's NOTIFICATION_EVENTS). */
  event?: string;
  entityType?:
    | "booking"
    | "booking_series"
    | "driver_application"
    | "driver"
    | "rider"
    | "funding_source"
    | "user"
    | "system"
    | "broadcast";
  entityId?: string;
  /** Dashboard path that opens the record. */
  link?: string;
  /** QA-14 urgency: passive = bell only (no toast), urgent = stays until closed. */
  urgency?: "passive" | "normal" | "urgent";
  ackRequired?: boolean;
  silent?: boolean;
  /** Who did the action (user id), or null for system / rider-app events. */
  actorId?: string | null;
  /** Backend dedupe key; used as the toast id when `_id` is missing. */
  dedupeKey?: string;
};

type InvalidationTag = NonNullable<Parameters<typeof baseApi.util.invalidateTags>[0][number]>;

/** Lists to refresh for a live event, so open pages show the change. */
const tagsForEvent = (event: AdminNotificationEvent) => {
  const tags: (
    | { type: "bookings"; id: "LIST" }
    | { type: "Riders"; id: "LIST" }
    | { type: "ActiveTrips"; id: "LIST" }
    | "bookings"
    | "Payments"
    | "Applications"
    | "Drivers"
    | "RiderEligibility"
    | "DashboardOverview"
  )[] = [];
  if (event?.bookingId || event?.entityType === "booking" || event?.entityType === "booking_series") {
    tags.push("bookings", { type: "ActiveTrips", id: "LIST" }, "DashboardOverview");
  }
  if (event?.bookingId || event?.event?.startsWith("payment.")) tags.push("Payments");
  if (event?.entityType === "driver_application") tags.push("Applications");
  if (event?.entityType === "driver") tags.push("Drivers");
  // Rider sign-up, ban / reactivate and approved-list changes made elsewhere (the app, another
  // staff member, an import): refresh the Riders list (Active count) and the approved list.
  if (event?.entityType === "rider" || event?.event?.startsWith("eligibility.")) {
    tags.push({ type: "Riders", id: "LIST" }, "RiderEligibility");
  }
  return tags;
};

/** Wait this long after a live event before refreshing, so a burst of events = one refetch. */
const INVALIDATE_BATCH_MS = 500;

const tagKey = (tag: InvalidationTag) =>
  typeof tag === "string" ? tag : `${tag.type}:${String(tag.id ?? "")}`;

/** User id from a JWT (`userId`, else `_id` / `id` / `sub`), or null. */
const userIdFromToken = (token: string | null | undefined): string | null => {
  const part = token?.replace(/^Bearer\s+/i, "").split(".")[1];
  if (!part) return null;
  try {
    const json = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    const id = json?.userId ?? json?._id ?? json?.id ?? json?.sub;
    return id ? String(id) : null;
  } catch {
    return null;
  }
};

/** Backend origin: VITE_API_BASE_URL without the /api/v1 part. */
const socketOrigin = () =>
  env.apiBaseUrl
    .replace(/\/api\/v\d+\/?$/i, "")
    .replace(/\/$/, "");

/**
 * Live admin notifications (e.g. a rider's payment went through or failed
 * when the driver arrived). While signed in, one socket is open; each event shows a toast and
 * refreshes the bell count, the Notifications page and the bookings lists.
 *
 * One-toast rule: an event caused by the signed-in user (`actorId === me`) shows no toast —
 * that action already showed its own — but the bell and lists still refresh. Toasts use the
 * notification id, so a repeated delivery replaces the toast instead of stacking.
 * List refreshes are batched: all tags from events within 500 ms are invalidated once.
 */
export const useAdminSocket = (token: string | null | undefined) => {
  const dispatch = useAppDispatch();
  const authUser = useAppSelector((state) => state.auth?.user);
  const storeUserId = authUser?._id ?? authUser?.id ?? authUser?.userId ?? null;
  const myIdRef = useRef<string | null>(null);
  useEffect(() => {
    myIdRef.current = storeUserId ? String(storeUserId) : userIdFromToken(token);
  }, [storeUserId, token]);

  useEffect(() => {
    const cleanToken = token?.replace(/^Bearer\s+/i, "").trim();
    if (!cleanToken) return;

    const socket = io(socketOrigin(), {
      auth: { token: cleanToken },
      // Dev tunnels answer with a warning page unless this header is sent
      // (used by the HTTP long-polling transport; ignored by other hosts).
      extraHeaders: { "X-Tunnel-Skip-AntiPhishing-Page": "true" },
      reconnectionDelayMax: 10_000,
    });

    const pending = new Map<string, InvalidationTag>();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const flush = () => {
      if (timer) clearTimeout(timer);
      timer = null;
      if (!pending.size) return;
      const tags = Array.from(pending.values());
      pending.clear();
      dispatch(baseApi.util.invalidateTags(tags));
    };
    const queueInvalidate = (tags: InvalidationTag[]) => {
      tags.forEach((tag) => pending.set(tagKey(tag), tag));
      if (!timer) timer = setTimeout(flush, INVALIDATE_BATCH_MS);
    };

    socket.on(ADMIN_NOTIFICATION_EVENT, (event: AdminNotificationEvent) => {
      // Plain sentence from the backend, shown as-is.
      const message = event?.text || "New notification";
      const toastId = `live-${event?._id || event?.dedupeKey || message}`;
      const byMe =
        event?.actorId != null && myIdRef.current != null && String(event.actorId) === myIdRef.current;
      if (byMe || event?.silent || event?.urgency === "passive") {
        // Bell row only (own action: its button already showed the one toast).
      } else if (event?.urgency === "urgent") {
        showUrgentToast(event._id || event.dedupeKey || message, {
          title: message,
          description: event.description,
          onAcknowledge: event?._id
            ? async () => {
                try {
                  await dispatch(
                    notifyApi.endpoints.acknowledgeNotification.initiate(event._id),
                  ).unwrap();
                } catch (err) {
                  throw new Error(
                    getUserFacingApiError(err),
                  );
                }
              }
            : undefined,
        });
      } else if (event?.kind === "payment-failed" || event?.event === "payment.failed")
        toast.error(message, { id: toastId, duration: 8000 });
      else toast.success(message, { id: toastId, duration: 6000 });

      queueInvalidate([
        { type: "Notifications", id: "UNREAD_COUNT" },
        { type: "Notifications", id: "LIST" },
        ...tagsForEvent(event),
      ]);
    });

    socket.on("connect_error", (error) => {
      if (import.meta.env.DEV) console.warn("[admin socket]", error.message);
    });

    return () => {
      socket.off(ADMIN_NOTIFICATION_EVENT);
      socket.disconnect();
      flush();
    };
  }, [token, dispatch]);
};
