import { useEffect, useMemo, useState } from "react";
import { Loader2, PencilLine } from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button, Card, SearchInput } from "@/shared/components/ui";
import {
  useUpdateNotifySettingsMutation,
  type NotifyAudience,
  type NotifyCatalog,
  type NotifyChannel,
  type NotifyEvent,
  type NotifyUrgency,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import {
  AUDIENCE_LABEL,
  AUDIENCE_ORDER,
  CHANNEL_LABEL,
  CHANNEL_ORDER,
  URGENCY_LABEL,
  Switch,
  buildEventPatch,
  categoryLabel,
  channelsEqual,
  selectClass,
} from "../shared";
import { EventTextModal } from "./EventTextModal";

type Draft = Pick<NotifyEvent, "enabled" | "urgency" | "channels">;

const draftOf = (ev: NotifyEvent): Draft => ({
  enabled: ev.enabled,
  urgency: ev.urgency,
  channels: ev.channels,
});

const EventRow = ({
  ev,
  smsReady,
  onEditText,
}: {
  ev: NotifyEvent;
  smsReady: boolean;
  onEditText: (ev: NotifyEvent) => void;
}) => {
  const [draft, setDraft] = useState<Draft>(() => draftOf(ev));
  const [save, { isLoading }] = useUpdateNotifySettingsMutation();
  useEffect(() => setDraft(draftOf(ev)), [ev]);

  const dirty =
    draft.enabled !== ev.enabled ||
    draft.urgency !== ev.urgency ||
    !channelsEqual(draft.channels, ev.channels);

  const toggleChannel = (a: NotifyAudience, c: NotifyChannel) =>
    setDraft((d) => {
      const cur = d.channels[a] ?? [];
      const next = cur.includes(c) ? cur.filter((x) => x !== c) : [...cur, c];
      return { ...d, channels: { ...d.channels, [a]: next } };
    });

  const onSave = async () => {
    try {
      await save({ events: { [ev.key]: buildEventPatch(ev, draft) } }).unwrap();
      toast.success(`"${ev.label}" saved`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the notification"));
    }
  };

  const audiences = AUDIENCE_ORDER.filter((a) => ev.allowedChannels[a]?.length);
  const off = !draft.enabled;

  return (
    <div className="px-5 py-4 border-b border-line-2 last:border-0">
      <div className="flex flex-col lg:flex-row lg:items-start gap-4">
        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className={`text-sm font-semibold ${off ? "text-ink-4" : "text-ink"}`}>
              {ev.label}
            </p>
            {ev.mandatory && <Badge variant="primary">Mandatory</Badge>}
            {draft.urgency === "urgent" && <Badge variant="urgent">Urgent</Badge>}
            {ev.ackRequired && <Badge variant="warning">Needs acknowledge</Badge>}
            {off && <Badge variant="neutral">Off</Badge>}
          </div>
          <p className="text-xs text-ink-4 mt-0.5">{ev.ids.join(", ")}</p>

          <div className="mt-3 space-y-2">
            {audiences.map((a) => {
              const allowed = CHANNEL_ORDER.filter((c) => ev.allowedChannels[a]?.includes(c));
              const legacy = ev.legacy[a] ?? [];
              return (
                <div key={a} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                  <span className="w-28 shrink-0 text-xs font-semibold text-ink-3">
                    {AUDIENCE_LABEL[a]}
                  </span>
                  {allowed.map((c) => {
                    // Sent by the older code path, not by this switch.
                    const existing = legacy.includes(c);
                    const checked = existing || (draft.channels[a]?.includes(c) ?? false);
                    return (
                      <label
                        key={c}
                        title={
                          existing
                            ? "Already sent by the existing system. Always on; it can't be switched here."
                            : c === "sms" && !smsReady
                              ? "Can be chosen now. Nothing is sent until the SMS provider is set up."
                              : undefined
                        }
                        className={`inline-flex items-center gap-1.5 text-xs ${off || existing ? "text-ink-4" : "text-ink-2"} ${existing ? "cursor-not-allowed" : "cursor-pointer"}`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={existing}
                          onChange={() => toggleChannel(a, c)}
                          className="h-4 w-4 rounded border-line accent-primary"
                        />
                        {CHANNEL_LABEL[c]}
                        {legacy.includes(c) && (
                          <span className="text-xs text-ink-4">(existing)</span>
                        )}
                        {c === "sms" && !smsReady && (
                          <span className="text-xs text-warning">(provider off)</span>
                        )}
                      </label>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 lg:justify-end shrink-0">
          <select
            aria-label="Urgency"
            value={draft.urgency}
            onChange={(e) =>
              setDraft((d) => ({ ...d, urgency: e.target.value as NotifyUrgency }))
            }
            className={selectClass}
          >
            {(Object.keys(URGENCY_LABEL) as NotifyUrgency[]).map((u) => (
              <option key={u} value={u}>
                {URGENCY_LABEL[u]}
                {u === ev.defaultUrgency ? " (default)" : ""}
              </option>
            ))}
          </select>
          <div
            className="flex items-center gap-2"
            title={ev.mandatory ? "Mandatory notices are always sent" : undefined}
          >
            <Switch
              label={`Send "${ev.label}"`}
              on={draft.enabled}
              disabled={ev.mandatory}
              onChange={(v) => setDraft((d) => ({ ...d, enabled: v }))}
            />
          </div>
          <Button variant="outline" size="sm" icon={PencilLine} onClick={() => onEditText(ev)}>
            Edit text
          </Button>
        </div>
      </div>

      {dirty && (
        <div className="flex justify-end gap-2 mt-3">
          <Button
            variant="ghost"
            size="sm"
            disabled={isLoading}
            onClick={() => setDraft(draftOf(ev))}
          >
            Cancel
          </Button>
          <Button variant="primary" size="sm" disabled={isLoading} onClick={onSave}>
            {isLoading && <Loader2 size={14} className="animate-spin" />}
            Save
          </Button>
        </div>
      )}
    </div>
  );
};

export const EventsTab = ({ catalog }: { catalog: NotifyCatalog }) => {
  const [search, setSearch] = useState("");
  const [editKey, setEditKey] = useState<string | null>(null);
  const editing = catalog.events.find((e) => e.key === editKey) ?? null;

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = q
      ? catalog.events.filter(
          (e) =>
            e.label.toLowerCase().includes(q) ||
            e.key.toLowerCase().includes(q) ||
            e.ids.some((id) => id.toLowerCase().includes(q)),
        )
      : catalog.events;
    const order = [...catalog.categories, ...list.map((e) => e.category)];
    const cats = [...new Set(order)];
    return cats
      .map((c) => ({ category: c, events: list.filter((e) => e.category === c) }))
      .filter((g) => g.events.length > 0);
  }, [catalog, search]);

  return (
    <div className="space-y-5">
      <div className="max-w-sm">
        <SearchInput
          value={search}
          onChange={setSearch}
          paramName="eventSearch"
          debounceMs={250}
          placeholder="Search by name or N-number"
        />
      </div>

      <div className="rounded-lg border border-line-2 bg-bg px-4 py-3 text-xs text-ink-3 space-y-1">
        <p>
          Each row shows only the channels this notice can use for that person. A missing
          channel (for example no SMS) is not part of that notice.
        </p>
        <p>
          <span className="font-semibold">(existing)</span>: already sent by the existing
          system, so it is always on and can't be switched here.
        </p>
        <p>
          <span className="font-semibold">(provider off)</span>: SMS can be chosen now, but
          nothing is sent until the SMS provider is set up.
        </p>
      </div>

      {groups.length === 0 && (
        <p className="text-sm text-ink-4 py-10 text-center">No notifications match.</p>
      )}

      {groups.map((g) => (
        <Card key={g.category}>
          <div className="px-5 py-3 bg-bg border-b border-line-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-ink">{categoryLabel(g.category)}</p>
            <span className="text-xs text-ink-4">{g.events.length}</span>
          </div>
          {g.events.map((ev) => (
            <EventRow
              key={ev.key}
              ev={ev}
              smsReady={catalog.providers.sms}
              onEditText={(e) => setEditKey(e.key)}
            />
          ))}
        </Card>
      ))}

      {editing && (
        <EventTextModal
          ev={editing}
          variables={catalog.variables}
          onClose={() => setEditKey(null)}
        />
      )}
    </div>
  );
};
