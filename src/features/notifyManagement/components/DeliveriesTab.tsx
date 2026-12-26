import { useMemo, useState } from "react";
import { Inbox, Loader2, RotateCw } from "lucide-react";
import toast from "react-hot-toast";
import {
  Badge,
  Card,
  ConfirmationModal,
  EmptyState,
  Pagination,
  QueryFeedback,
  UsDateInput,
} from "@/shared/components/ui";
import {
  useGetNotifyDeliveriesQuery,
  useResendNotifyDeliveryMutation,
  type DeliveryStatus,
  type NotifyCatalog,
  type NotifyChannel,
  type NotifyDelivery,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { AUDIENCE_LABEL, CHANNEL_LABEL, CHANNEL_ORDER, formatWhen, selectClass } from "../shared";

/** Why a delivery was skipped, in words. */
const REASON_LABEL: Record<string, string> = {
  no_staff:
    "No one else to tell: the person who made the change isn't notified, and no other staff in this group can see this record.",
  no_routing_address: "No email or phone set for this team on the Routing tab.",
  not_configured: "SMS provider is not set up yet.",
  preference_off: "Turned off in this person's notification preferences.",
  no_email: "This person has no email address.",
  no_phone: "This person has no mobile number.",
  no_sms_consent: "This person hasn't agreed to text messages.",
  already_notified: "Already notified about this.",
  channel_off: "Push is turned off for this event. It is still in the app's notification list.",
  test_mode_no_address: "Test mode is on but has no test address.",
};
const reasonLabel = (reason: string) => REASON_LABEL[reason] ?? reason.replace(/_/g, " ");

const STATUS_LABEL: Record<DeliveryStatus, string> = {
  queued: "Queued",
  sent: "Sent",
  failed: "Failed",
  skipped: "Skipped",
};

const STATUS_VARIANT: Record<DeliveryStatus, string> = {
  queued: "primary",
  sent: "accent",
  failed: "urgent",
  skipped: "warning",
};

/** Start / end of a local day as ISO, for the from / to filters. */
const dayStart = (ymd: string) => (ymd ? new Date(`${ymd}T00:00:00`).toISOString() : undefined);
const dayEnd = (ymd: string) => (ymd ? new Date(`${ymd}T23:59:59.999`).toISOString() : undefined);

const canResend = (d: NotifyDelivery) =>
  (d.status === "failed" || d.status === "skipped") && d.recipient && d.channel !== "dashboard";

export const DeliveriesTab = ({ catalog }: { catalog: NotifyCatalog }) => {
  const [status, setStatus] = useState<DeliveryStatus | "">("");
  const [channel, setChannel] = useState<NotifyChannel | "">("");
  const [event, setEvent] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [target, setTarget] = useState<NotifyDelivery | null>(null);

  const { data, isLoading, isFetching, isError, error, refetch } = useGetNotifyDeliveriesQuery(
    { status, channel, event, from: dayStart(from), to: dayEnd(to), page, limit },
    { refetchOnMountOrArgChange: true },
  );
  const [resend, { isLoading: resending }] = useResendNotifyDeliveryMutation();

  const labelOf = useMemo(() => {
    const m = new Map(catalog.events.map((e) => [e.key, e.label]));
    return (key: string) => m.get(key) ?? key;
  }, [catalog.events]);

  const events = useMemo(
    () => [...catalog.events].sort((a, b) => a.label.localeCompare(b.label)),
    [catalog.events],
  );

  const items = data?.items ?? [];
  const last24h = data?.last24h ?? {};
  const pg = data?.pagination;

  const filter = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const confirmResend = async () => {
    if (!target) return;
    try {
      await resend(target._id).unwrap();
      toast.success("Sent again");
      setTarget(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send it again"));
    }
  };

  const recipientName = (d: NotifyDelivery) =>
    d.recipient
      ? [d.recipient.firstName, d.recipient.lastName].filter(Boolean).join(" ") || "Unnamed"
      : null;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {(["sent", "queued", "failed", "skipped"] as DeliveryStatus[]).map((s) => (
          <Card key={s} className="p-4">
            <p className="text-xs font-semibold text-ink-4">{STATUS_LABEL[s]} · last 24h</p>
            <p
              className={`text-2xl font-semibold mt-1 tabular-nums ${
                s === "failed" && last24h[s] ? "text-urgent" : "text-ink"
              }`}
            >
              {last24h[s] ?? 0}
            </p>
          </Card>
        ))}
      </div>

      <Card className="p-4 !overflow-visible">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <label className="block">
            <span className="text-xs font-semibold text-ink-3">Status</span>
            <select
              value={status}
              onChange={(e) => filter(setStatus)(e.target.value as DeliveryStatus | "")}
              className={`${selectClass} w-full mt-1.5`}
            >
              <option value="">All</option>
              {(Object.keys(STATUS_LABEL) as DeliveryStatus[]).map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-ink-3">Channel</span>
            <select
              value={channel}
              onChange={(e) => filter(setChannel)(e.target.value as NotifyChannel | "")}
              className={`${selectClass} w-full mt-1.5`}
            >
              <option value="">All</option>
              {CHANNEL_ORDER.map((c) => (
                <option key={c} value={c}>
                  {CHANNEL_LABEL[c]}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-ink-3">Notification</span>
            <select
              value={event}
              onChange={(e) => filter(setEvent)(e.target.value)}
              className={`${selectClass} w-full mt-1.5`}
            >
              <option value="">All</option>
              {events.map((e) => (
                <option key={e.key} value={e.key}>
                  {e.label}
                </option>
              ))}
            </select>
          </label>
          <div>
            <span className="text-xs font-semibold text-ink-3">From</span>
            <UsDateInput
              aria-label="From date"
              value={from}
              max={to || undefined}
              onChange={filter(setFrom)}
              className="mt-1.5"
            />
          </div>
          <div>
            <span className="text-xs font-semibold text-ink-3">To</span>
            <UsDateInput
              aria-label="To date"
              value={to}
              min={from || undefined}
              onChange={filter(setTo)}
              className="mt-1.5"
            />
          </div>
        </div>
      </Card>

      {isError ? (
        <QueryFeedback
          title="Could not load delivery history"
          message={apiErrorMessage(error, "Unable to fetch delivery history.")}
          onRetry={() => refetch()}
        />
      ) : isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title="No deliveries"
          description="Every notification sent (or not sent) is listed here with its result."
        />
      ) : (
        <Card className="overflow-hidden">
          <div
            className={`overflow-x-auto transition-opacity ${isFetching ? "opacity-60" : ""}`}
            aria-busy={isFetching}
          >
            <table className="w-full min-w-[880px] text-left">
              <thead>
                <tr className="bg-bg border-b border-line-2 text-xs font-semibold text-ink-4">
                  <th className="px-5 py-3">Time</th>
                  <th className="px-5 py-3">Notification</th>
                  <th className="px-5 py-3">Recipient</th>
                  <th className="px-5 py-3">Channel</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {items.map((d) => {
                  const name = recipientName(d);
                  return (
                    <tr key={d._id} className="text-sm align-top">
                      <td className="px-5 py-3.5 text-xs text-ink-3 whitespace-nowrap">
                        {formatWhen(d.createdAt)}
                      </td>
                      <td className="px-5 py-3.5 max-w-xs">
                        <p className="font-semibold text-ink">{labelOf(d.event)}</p>
                        <p className="text-xs text-ink-4">{(d.ids ?? []).join(", ")}</p>
                        {d.title && (
                          <p className="text-xs text-ink-3 mt-1 line-clamp-2" title={d.body}>
                            {d.title}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        {name ? (
                          <>
                            <p className="text-ink-2">{name}</p>
                            <p className="text-xs text-ink-4 capitalize">
                              {d.recipient?.role || AUDIENCE_LABEL[d.audience] || d.audience}
                              {d.to ? ` · ${d.to}` : ""}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="text-ink-2 break-all">{d.to || "—"}</p>
                            <p className="text-xs text-ink-4">
                              {AUDIENCE_LABEL[d.audience] ?? d.audience}
                            </p>
                          </>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-ink-2">
                        {CHANNEL_LABEL[d.channel] ?? d.channel}
                      </td>
                      <td className="px-5 py-3.5">
                        <Badge variant={STATUS_VARIANT[d.status] ?? "neutral"}>
                          {STATUS_LABEL[d.status] ?? d.status}
                        </Badge>
                        {d.reason && (
                          <p className="text-xs text-ink-4 mt-1">{reasonLabel(d.reason)}</p>
                        )}
                        {d.resentBy && <p className="text-xs text-ink-4 mt-1">Resent</p>}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        {canResend(d) && (
                          <button
                            type="button"
                            onClick={() => setTarget(d)}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border whitespace-nowrap bg-primary-tint text-primary border-primary/15 hover:bg-primary-light"
                          >
                            <RotateCw size={12} /> Resend
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {pg && (
            <div className="border-t border-line-2">
              <Pagination
                currentPage={pg.page}
                totalPages={Math.max(1, pg.totalPage)}
                totalItems={pg.total}
                itemsPerPage={limit}
                itemsPerPageOptions={[25, 50, 100]}
                onPageChange={setPage}
                onItemsPerPageChange={(n) => {
                  setLimit(n);
                  setPage(1);
                }}
              />
            </div>
          )}
        </Card>
      )}

      <ConfirmationModal
        isOpen={Boolean(target)}
        title="Send again?"
        message={
          target
            ? `"${target.title || labelOf(target.event)}" is sent again by ${CHANNEL_LABEL[target.channel] ?? target.channel} to ${recipientName(target) ?? target.to ?? "the recipient"}.`
            : ""
        }
        confirmText="Resend"
        isLoading={resending}
        onConfirm={confirmResend}
        onClose={() => !resending && setTarget(null)}
      />
    </div>
  );
};
