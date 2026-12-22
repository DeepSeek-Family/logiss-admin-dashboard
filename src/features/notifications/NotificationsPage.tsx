import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, AlertTriangle } from "lucide-react";
import { Pagination } from "@/shared/components/ui";
import { NotificationList } from "@/features/notifications";
import {
  useGetNotificationsQuery,
  useGetUnreadNotificationCountQuery,
  useMarkAllNotificationsReadMutation,
  useMarkNotificationReadMutation,
} from "@/redux/api/notificationsApi";
import { useAcknowledgeNotificationMutation } from "@/redux/api/notifyApi";
import {
  mapApiNotification,
  type MappedNotification,
} from "@/features/notifications/utils/mapNotification";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { toast } from "react-hot-toast";

const Notifications = ({ role: _role }: { role?: string | null }) => {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);
  /** Marked read here; shown at once, before the list refetches. */
  const [readNow, setReadNow] = useState<Set<string>>(() => new Set());

  const { data, isLoading, isError, refetch } = useGetNotificationsQuery(
    { page: currentPage, limit: itemsPerPage },
    { refetchOnMountOrArgChange: true },
  );

  const { data: apiUnreadCount = 0 } = useGetUnreadNotificationCountQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [markAllNotificationsRead, { isLoading: isMarkingAllRead }] =
    useMarkAllNotificationsReadMutation();
  const [markNotificationRead] = useMarkNotificationReadMutation();
  const [acknowledge] = useAcknowledgeNotificationMutation();
  const [ackingId, setAckingId] = useState<string | null>(null);

  const acknowledgeNotice = async (n: MappedNotification) => {
    const id = String(n.id);
    setAckingId(id);
    try {
      await acknowledge(id).unwrap();
      toast.success("Acknowledged");
      refetch();
    } catch (e: unknown) {
      toast.error(apiErrorMessage(e, "Could not acknowledge"));
    } finally {
      setAckingId(null);
    }
  };

  const combined = useMemo(
    () =>
      (data?.data ?? [])
        .map(mapApiNotification)
        .map((n) => (readNow.has(String(n.id)) ? { ...n, read: true } : n))
        .sort((a, b) => new Date(b.time).getTime() - new Date(a.time).getTime()),
    [data, readNow],
  );

  const unreadCount = apiUnreadCount;
  const pagination = data?.pagination;
  const totalPages = pagination?.totalPage ?? 1;
  const totalItems = pagination?.total ?? combined.length;

  const markAllRead = async () => {
    try {
      await markAllNotificationsRead().unwrap();
      toast.success("All notifications marked as read");
      refetch();
    } catch (e: unknown) {
      toast.error(apiErrorMessage(e, "Failed to mark notifications as read"));
    }
  };

  /** Click: mark this one read, then open its record (if it has one). */
  const openNotification = (n: MappedNotification) => {
    const id = String(n.id);
    if (!n.read) {
      setReadNow((prev) => new Set(prev).add(id));
      markNotificationRead(id)
        .unwrap()
        .catch((e) => {
          setReadNow((prev) => {
            const next = new Set(prev);
            next.delete(id);
            return next;
          });
          toast.error(apiErrorMessage(e, "Could not mark the notification as read"), { id: `mark-read:${id}` });
        });
    }
    if (n.link) navigate(n.link);
  };

  if (isLoading && combined.length === 0) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-8 h-8 text-primary animate-spin" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto space-y-5   duration-500 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold text-ink flex items-center gap-2">
            Notifications
            {unreadCount > 0 && (
              <span className="text-sm font-medium text-white bg-urgent rounded-full px-2 py-0.5 leading-none">
                {unreadCount}
              </span>
            )}
          </h1>
          <p className="text-sm text-ink-4 mt-0.5">Fleet, trip, and system alerts</p>
        </div>
        <div className="flex gap-2">
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              disabled={isMarkingAllRead}
              className="text-xs text-primary hover:underline font-semibold disabled:opacity-50"
            >
              {isMarkingAllRead ? "Marking…" : "Mark all as read"}
            </button>
          )}
        </div>
      </div>

      {isError && (
        <div className="flex items-center gap-2 text-sm text-urgent bg-urgent/5 border border-urgent/20 rounded-xl px-4 py-3">
          <AlertTriangle size={16} />
          Could not load notifications from the server.
          <button
            type="button"
            onClick={() => refetch()}
            className="ml-auto text-xs font-semibold underline"
          >
            Retry
          </button>
        </div>
      )}

      <NotificationList
        filtered={combined}
        onOpen={openNotification}
        onAcknowledge={acknowledgeNotice}
        ackingId={ackingId}
      />

      {totalItems > 0 && (
        <Pagination
          currentPage={currentPage}
          totalPages={Math.max(1, totalPages)}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={setCurrentPage}
          onItemsPerPageChange={(size) => {
            setItemsPerPage(size);
            setCurrentPage(1);
          }}
        />
      )}
    </div>
  );
};

export default Notifications;
