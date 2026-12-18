import { useEffect } from "react";
import { io } from "socket.io-client";
import toast from "react-hot-toast";
import { baseApi } from "@/redux/baseApi";
import { useAppDispatch } from "@/redux/hooks";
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
};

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

/** Backend origin: VITE_API_BASE_URL without the /api/v1 part. */
const socketOrigin = () =>
  env.apiBaseUrl
    .replace(/\/api\/v\d+\/?$/i, "")
    .replace(/\/$/, "");

/**
 * Live admin notifications (e.g. a rider's payment went through or failed
 * when the driver arrived). While signed in, one socket is open; each event shows a toast and
 * refreshes the bell count, the Notifications page and the bookings lists.
 */
export const useAdminSocket = (token: string | null | undefined) => {
  const dispatch = useAppDispatch();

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

    socket.on(ADMIN_NOTIFICATION_EVENT, (event: AdminNotificationEvent) => {
      // Plain sentence from the backend, shown as-is.
      const message = event?.text || "New notification";
      if (event?.silent || event?.urgency === "passive") {
        // Bell row only.
      } else if (event?.urgency === "urgent") {
        showUrgentToast(event._id || message, {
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
        toast.error(message, { duration: 8000 });
      else toast.success(message, { duration: 6000 });

      dispatch(
        baseApi.util.invalidateTags([
          { type: "Notifications", id: "UNREAD_COUNT" },
          { type: "Notifications", id: "LIST" },
          ...tagsForEvent(event),
        ]),
      );
    });

    socket.on("connect_error", (error) => {
      if (import.meta.env.DEV) console.warn("[admin socket]", error.message);
    });

    return () => {
      socket.off(ADMIN_NOTIFICATION_EVENT);
      socket.disconnect();
    };
  }, [token, dispatch]);
};
