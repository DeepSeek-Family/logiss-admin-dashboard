import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Eye, Headset, Loader2, Send, ShieldCheck, User, Users, X } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/shared/components/ui";
import {
  usePreviewBroadcastMutation,
  useSendPushNotificationMutation,
  type BroadcastChannel,
  type IBroadcastPreview,
} from "@/redux/api/pushNotificationsApi";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";

const CHANNELS: { key: BroadcastChannel; label: string }[] = [
  { key: "push", label: "Push" },
  { key: "email", label: "Email" },
  { key: "sms", label: "SMS" },
];

const ROLE_LABEL: Record<string, string> = {
  USER: "Riders",
  DRIVER: "Drivers",
  DISPATCHER: "Dispatchers",
  SUPER_ADMIN: "Admins",
};
import { useGetRidersQuery } from "@/redux/api/ridersApi";
import { useGetDriversQuery } from "@/redux/api/driversApi";

const MESSAGE_MAX = 200;

interface SendPushNotificationModalProps {
  onClose: () => void;
  /** Called after a successful send so the page can show the new entry. */
  onSent?: () => void;
}

export const SendPushNotificationModal = ({ onClose, onSent }: SendPushNotificationModalProps) => {
  // Only the count is needed: ask for 1 row and read the paginated total.
  const { data: driversResponse } = useGetDriversQuery({ page: 1, limit: 1 });
  const { data: ridersResponse } = useGetRidersQuery();
  const [sendPushNotification, { isLoading: isSending }] = useSendPushNotificationMutation();
  const [previewBroadcast, { isLoading: isPreviewing }] = usePreviewBroadcastMutation();
  const { data: countiesRes } = useGetCountyNamesQuery();
  const counties = useMemo(
    () =>
      [...(countiesRes?.data ?? [])].sort((a, b) => String(a.name).localeCompare(String(b.name))),
    [countiesRes],
  );
  const [countyIds, setCountyIds] = useState<string[]>([]);
  const [channels, setChannels] = useState<BroadcastChannel[]>(["push"]);
  const [preview, setPreview] = useState<IBroadcastPreview | null>(null);

  const driversCount = driversResponse?.pagination?.total ?? driversResponse?.data?.length ?? 0;
  const ridersCount = ridersResponse?.data?.length || 0;

  const AUDIENCES = useMemo(
    () => [
      {
        id: "all_riders",
        apiAudience: "USER",
        label: "All Riders",
        icon: User,
        channel: "Rider app",
        count: ridersCount,
      },
      {
        id: "all_drivers",
        apiAudience: "DRIVER",
        label: "All Drivers",
        icon: Users,
        channel: "Driver app",
        count: driversCount,
      },
      {
        id: "all",
        apiAudience: "ALL",
        label: "All (Riders & Drivers)",
        icon: ShieldCheck,
        channel: "All Apps",
        count: driversCount + ridersCount,
      },
      {
        id: "dispatchers",
        // Was "USER": a "Dispatchers" broadcast went to every rider.
        apiAudience: "DISPATCHER",
        label: "Dispatchers",
        icon: Headset,
        channel: "Dashboard",
        count: 1,
      },
    ],
    [driversCount, ridersCount],
  );

  const [audience, setAudience] = useState<string>("all_riders");
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const selected = AUDIENCES.find((a) => a.id === audience) || AUDIENCES[0];

  // Any change makes the last preview stale.
  useEffect(() => setPreview(null), [audience, title, message, countyIds, channels]);

  // The send button names the real audience. The local totals don't know
  // the Funding Source filter, so with a filter the count comes only from the
  // server preview (same targeting as sending), and sending waits for it.
  const filtered = countyIds.length > 0;
  const fundingLabel = !filtered
    ? ""
    : countyIds.length === 1
      ? ` in ${counties.find((c) => c._id === countyIds[0])?.name ?? "1 Funding Source"}`
      : ` in ${countyIds.length} Funding Sources`;
  const sendCount = preview ? preview.recipients : filtered ? null : selected.count;
  const needsPreview = filtered && !preview;

  const payload = () => ({
    title: title.trim(),
    description: message.trim(),
    audience: selected.apiAudience || "ALL",
    ...(countyIds.length ? { countyIds } : {}),
    channels,
  });

  const handlePreview = async () => {
    if (!title.trim() || !message.trim()) {
      toast.error("Please enter a title and message.");
      return;
    }
    try {
      setPreview(await previewBroadcast(payload()).unwrap());
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not preview recipients"));
    }
  };

  const toggle = <T,>(list: T[], v: T) =>
    list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSending) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isSending, onClose]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) {
      toast.error("Please enter a title and message.");
      return;
    }

    try {
      if (!channels.length) {
        toast.error("Choose at least one channel.");
        return;
      }
      if (needsPreview) {
        toast.error("Preview recipients first, so you can see who this goes to.");
        return;
      }
      await sendPushNotification(payload()).unwrap();

      // Dispatchers get a stored notification from the server (bell +
      // Notifications page), so no local copy is kept here any more.
      toast.success(`Sent to ${selected.label}${fundingLabel}`);
      onSent?.();
      onClose();
    } catch (err: any) {
      toast.error(apiErrorMessage(err, "Failed to send notification"));
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-ink/50 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0" onClick={() => !isSending && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="send-push-title"
        className="relative bg-white rounded-2xl shadow-lg max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-line-2 shrink-0 flex items-start justify-between gap-4">
          <div>
            <h3
              id="send-push-title"
              className="text-xl font-semibold text-ink flex items-center gap-2"
            >
              <Send className="text-primary" size={20} /> New Push Notification
            </h3>
            <p className="text-sm text-ink-3 mt-0.5">
              Broadcast a real-time alert to rider/driver apps or internal staff.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="p-1.5 rounded-lg text-ink-4 hover:text-ink hover:bg-bg transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSend} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <fieldset>
              <legend className="text-xs font-semibold text-ink-3 mb-2">Audience</legend>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {AUDIENCES.map((a) => {
                  const on = audience === a.id;
                  return (
                    <button
                      key={a.id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setAudience(a.id)}
                      className={`text-left p-3 rounded-xl border-2 transition-colors ${on ? "border-primary bg-primary-tint/20" : "border-line-2 bg-bg hover:border-primary/40"}`}
                    >
                      <a.icon size={16} className={on ? "text-primary" : "text-ink-4"} />
                      <p
                        className={`text-xs font-semibold mt-1.5 ${on ? "text-primary" : "text-ink"}`}
                      >
                        {a.label}
                      </p>
                      <p className="text-xs text-ink-4 mt-0.5">
                        {a.count} · {a.channel}
                      </p>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <div>
              <label htmlFor="push-title" className="block text-xs font-semibold text-ink-3 mb-1.5">
                Title *
              </label>
              <input
                id="push-title"
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Notification title..."
                autoFocus
                className="w-full text-sm font-semibold text-ink border border-line-2 rounded-xl px-4 py-3 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-colors"
              />
            </div>

            <div>
              <div className="flex items-baseline justify-between mb-1.5">
                <label htmlFor="push-message" className="text-xs font-semibold text-ink-3">
                  Message *
                </label>
                <span className="text-xs text-ink-4 tabular-nums">
                  {message.length}/{MESSAGE_MAX}
                </span>
              </div>
              <textarea
                id="push-message"
                value={message}
                onChange={(e) => setMessage(e.target.value.slice(0, MESSAGE_MAX))}
                placeholder="Write your message..."
                rows={4}
                className="w-full text-sm text-ink border border-line-2 rounded-xl px-4 py-3 bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10 transition-colors resize-none"
              />
            </div>

            <fieldset>
              <legend className="text-xs font-semibold text-ink-3 mb-1">
                Funding Sources (optional)
              </legend>
              <p className="text-xs text-ink-4 mb-2">
                {countyIds.length
                  ? `Only people in ${countyIds.length} selected Funding Source${countyIds.length === 1 ? "" : "s"}.`
                  : "None selected: everyone in the audience."}
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-32 overflow-y-auto">
                {counties.map((c) => {
                  const on = countyIds.includes(c._id);
                  return (
                    <button
                      key={c._id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setCountyIds((ids) => toggle(ids, c._id))}
                      className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
                        on
                          ? "bg-primary text-white border-primary"
                          : "bg-bg text-ink-3 border-line hover:text-ink"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset>
              <legend className="text-xs font-semibold text-ink-3 mb-2">Channels</legend>
              <div className="flex flex-wrap gap-4">
                {CHANNELS.map((c) => (
                  <label key={c.key} className="inline-flex items-center gap-1.5 text-sm text-ink-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={channels.includes(c.key)}
                      onChange={() => setChannels((cs) => toggle(cs, c.key))}
                      className="h-4 w-4 rounded border-line accent-primary"
                    />
                    {c.label}
                  </label>
                ))}
              </div>
              {channels.includes("sms") && (
                <p className="text-xs text-ink-4 mt-1.5">
                  Texts go only to people who agreed to text messages.
                </p>
              )}
            </fieldset>

            {preview && (
              <div className="rounded-xl border border-line-2 bg-bg p-4 space-y-2">
                <p className="text-sm font-semibold text-ink">
                  {preview.recipients} recipient{preview.recipients === 1 ? "" : "s"}
                </p>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(preview.byRole ?? {}).map(([role, n]) => (
                    <span
                      key={role}
                      className="text-xs font-semibold text-ink-3 bg-white border border-line rounded-lg px-2 py-1"
                    >
                      {ROLE_LABEL[role] ?? role}: {n}
                    </span>
                  ))}
                </div>
                {preview.sample && (
                  <div className="pt-2 border-t border-line-2 space-y-1">
                    <p className="text-xs font-semibold text-ink-4">Sample</p>
                    <p className="text-sm font-semibold text-ink">{preview.sample.title}</p>
                    <p className="text-sm text-ink-2">{preview.sample.body}</p>
                    {channels.includes("sms") && preview.sample.sms && (
                      <p className="text-xs text-ink-4">
                        SMS (sent without the title): {preview.sample.sms}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-line-2 flex justify-end gap-3 shrink-0">
            <Button
              type="button"
              variant="outline"
              icon={Eye}
              onClick={handlePreview}
              disabled={isSending || isPreviewing || !title.trim() || !message.trim()}
              className="mr-auto"
            >
              {isPreviewing ? "Checking…" : "Preview recipients"}
            </Button>
            <Button type="button" variant="outline" onClick={onClose} disabled={isSending}>
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={isSending || needsPreview || !title.trim() || !message.trim()}
              title={needsPreview ? "Preview recipients first" : undefined}
            >
              {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
              {isSending
                ? "Sending…"
                : needsPreview
                  ? `Preview to send to ${selected.label}${fundingLabel}`
                  : `Send to ${selected.label}${fundingLabel} (${sendCount})`}
            </Button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
