import { useState } from "react";
import { formatUsDateTime } from "@/utils/helpers";
import { Plus, X } from "lucide-react";
import type {
  NotifyAudience,
  NotifyChannel,
  NotifyEvent,
  NotifyEventPatch,
  NotifyUrgency,
  TemplateWho,
} from "@/redux/api/notifyApi";

export const AUDIENCE_LABEL: Record<NotifyAudience, string> = {
  rider: "Rider",
  driver: "Driver",
  user: "Account holder",
  dispatch: "Dispatch",
  admin: "Admin",
};

export const AUDIENCE_ORDER: NotifyAudience[] = ["rider", "driver", "user", "dispatch", "admin"];

export const CHANNEL_LABEL: Record<NotifyChannel, string> = {
  push: "Push",
  email: "Email",
  sms: "SMS",
  dashboard: "Dashboard",
};

export const CHANNEL_ORDER: NotifyChannel[] = ["dashboard", "push", "email", "sms"];

export const URGENCY_LABEL: Record<NotifyUrgency, string> = {
  passive: "Passive (bell only)",
  normal: "Normal",
  urgent: "Urgent",
};

export const WHO_LABEL: Record<TemplateWho, string> = {
  rider: "Rider",
  driver: "Driver",
  user: "Account holder",
  staff: "Staff (dispatch / admin)",
};

const CATEGORY_LABEL: Record<string, string> = {
  account: "Account & security",
  trip: "Trips",
  reminder: "Reminders",
  payment: "Payments",
  compliance: "Compliance & documents",
  incident: "Incidents",
  announcement: "Announcements",
  system: "System",
};

export const categoryLabel = (c: string) =>
  CATEGORY_LABEL[c] ?? (c ? c.charAt(0).toUpperCase() + c.slice(1) : "Other");

/** The preview endpoint expects an audience; staff text is shown as dispatch. */
export const audienceForWho = (who: TemplateWho): NotifyAudience =>
  who === "staff" ? "dispatch" : who;

export const inputClass =
  "w-full h-10 px-3 text-sm bg-white border border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:bg-bg disabled:text-ink-4";

export const selectClass =
  "h-10 px-3 text-sm bg-white border border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none disabled:bg-bg disabled:text-ink-4";

/** Same look as the settings ToggleRow switch, without the label row. */
export const Switch = ({
  on,
  onChange,
  disabled,
  label,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  label: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!on)}
    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 focus:outline-none focus:ring-2 focus:ring-primary/20 disabled:opacity-50 disabled:cursor-not-allowed ${on ? "bg-primary" : "bg-line"}`}
  >
    <span
      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform duration-200 ${on ? "translate-x-6" : "translate-x-1"}`}
    />
  </button>
);

const sameList = (a: string[] = [], b: string[] = []) =>
  a.length === b.length && a.every((x) => b.includes(x));

/**
 * The server replaces an event's whole override on save, so every save sends
 * the full state of that one event. Text equal to the default is left out so
 * it keeps following the default.
 */
export const buildEventPatch = (
  ev: NotifyEvent,
  change: Partial<Pick<NotifyEvent, "enabled" | "urgency" | "channels" | "templates">>,
): NotifyEventPatch => {
  // Only what differs from the loaded event: the server saves field by
  // field, so untouched fields keep their saved values.
  const out: NotifyEventPatch = {};
  if (change.enabled !== undefined && change.enabled !== ev.enabled && !ev.mandatory) {
    out.enabled = change.enabled;
  }
  if (change.urgency !== undefined && change.urgency !== ev.urgency) out.urgency = change.urgency;
  if (change.channels) {
    const outChannels: NotifyEventPatch["channels"] = {};
    for (const a of Object.keys(ev.allowedChannels) as NotifyAudience[]) {
      const next = change.channels[a] ?? [];
      const now = ev.channels[a] ?? [];
      const same = next.length === now.length && next.every((c) => now.includes(c));
      if (!same) outChannels[a] = next;
    }
    if (Object.keys(outChannels).length) out.channels = outChannels;
  }
  if (change.templates) {
    const outTemplates: NotifyEventPatch["templates"] = {};
    for (const who of Object.keys(ev.defaultTemplates) as TemplateWho[]) {
      const t = change.templates[who];
      const now = ev.templates[who];
      const d = ev.defaultTemplates[who];
      if (!t || !d) continue;
      if (now && t.title.trim() === now.title && t.body.trim() === now.body) continue;
      // Back to the default text: empty strings make the server use it.
      outTemplates[who] =
        t.title.trim() === d.title && t.body.trim() === d.body
          ? { title: "", body: "" }
          : { title: t.title, body: t.body };
    }
    if (Object.keys(outTemplates).length) out.templates = outTemplates;
  }
  return out;
};

export const channelsEqual = (a: NotifyEvent["channels"], b: NotifyEvent["channels"]) => {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<NotifyAudience>;
  for (const k of keys) if (!sameList(a[k], b[k])) return false;
  return true;
};

/** Editable list of emails or phone numbers. */
export const ListEditor = ({
  label,
  hint,
  values,
  onChange,
  placeholder,
  type = "email",
}: {
  label: string;
  hint?: string;
  values: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  type?: "email" | "tel";
}) => {
  const [draft, setDraft] = useState("");
  const add = () => {
    const v = draft.trim();
    if (!v || values.includes(v)) {
      setDraft("");
      return;
    }
    onChange([...values, v]);
    setDraft("");
  };
  return (
    <div>
      <p className="text-xs font-semibold text-ink-3">{label}</p>
      {hint && <p className="text-xs text-ink-4 mt-0.5">{hint}</p>}
      <div className="flex flex-wrap gap-1.5 mt-2">
        {values.length === 0 && <span className="text-xs text-ink-4">None</span>}
        {values.map((v) => (
          <span
            key={v}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-bg px-2 py-1 text-xs font-medium text-ink-2"
          >
            {v}
            <button
              type="button"
              aria-label={`Remove ${v}`}
              onClick={() => onChange(values.filter((x) => x !== v))}
              className="text-ink-4 hover:text-urgent"
            >
              <X size={12} />
            </button>
          </span>
        ))}
      </div>
      <div className="flex gap-2 mt-2">
        <input
          type={type}
          value={draft}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
          className={inputClass}
        />
        <button
          type="button"
          onClick={add}
          disabled={!draft.trim()}
          aria-label={`Add to ${label}`}
          className="shrink-0 inline-flex items-center justify-center w-10 h-10 rounded-xl border border-line bg-white text-ink-3 hover:bg-bg disabled:opacity-50"
        >
          <Plus size={16} />
        </button>
      </div>
    </div>
  );
};

/** Business time zone with its name (e.g. "12/18/2026, 3:05 PM EST"), like Push history. */
export const formatWhen = (iso?: string | null) => (iso ? formatUsDateTime(iso) || "—" : "—");
