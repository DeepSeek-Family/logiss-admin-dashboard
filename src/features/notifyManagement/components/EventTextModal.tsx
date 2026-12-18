import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Loader2, RotateCcw, Send, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/shared/components/ui";
import {
  usePreviewNotifyTemplateMutation,
  useSendNotifyTestMutation,
  useUpdateNotifySettingsMutation,
  type NotifyEvent,
  type NotifyPreview,
  type NotifyTemplate,
  type TemplateWho,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { WHO_LABEL, audienceForWho, buildEventPatch, inputClass, selectClass } from "../shared";

type Texts = Partial<Record<TemplateWho, NotifyTemplate>>;

const TEST_CHANNELS = [
  { value: "dashboard", label: "Dashboard (bell)" },
  { value: "email", label: "Email" },
  { value: "sms", label: "SMS" },
] as const;

export const EventTextModal = ({
  ev,
  variables,
  onClose,
}: {
  ev: NotifyEvent;
  variables: string[];
  onClose: () => void;
}) => {
  const whos = (Object.keys(ev.defaultTemplates) as TemplateWho[]).filter(
    (w) => ev.defaultTemplates[w],
  );
  const [who, setWho] = useState<TemplateWho>(whos[0] ?? "staff");
  const [texts, setTexts] = useState<Texts>(() => {
    const t: Texts = {};
    for (const w of whos) t[w] = { ...(ev.templates[w] ?? ev.defaultTemplates[w]!) };
    return t;
  });
  const [testChannel, setTestChannel] = useState<"dashboard" | "email" | "sms">("dashboard");
  const [preview, setPreview] = useState<NotifyPreview | null>(null);
  const [previewError, setPreviewError] = useState("");
  const focused = useRef<{ field: "title" | "body"; el: HTMLInputElement | HTMLTextAreaElement } | null>(
    null,
  );

  const [save, { isLoading: saving }] = useUpdateNotifySettingsMutation();
  const [runPreview, { isLoading: previewing }] = usePreviewNotifyTemplateMutation();
  const [sendTest, { isLoading: testing }] = useSendNotifyTestMutation();

  const current = texts[who] ?? { title: "", body: "" };
  const def = ev.defaultTemplates[who];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  // Live preview with sample values, a moment after typing stops.
  useEffect(() => {
    const t = setTimeout(() => {
      runPreview({
        event: ev.key,
        audience: audienceForWho(who),
        title: current.title,
        body: current.body,
      })
        .unwrap()
        .then((p) => {
          setPreview(p);
          setPreviewError("");
        })
        .catch((err) => setPreviewError(apiErrorMessage(err, "Preview not available")));
    }, 400);
    return () => clearTimeout(t);
  }, [ev.key, who, current.title, current.body, runPreview]);

  const setField = (field: "title" | "body", value: string) =>
    setTexts((t) => ({ ...t, [who]: { ...current, [field]: value } }));

  const insertVar = (name: string) => {
    const token = `{{${name}}}`;
    const f = focused.current;
    const field = f?.field ?? "body";
    const value = current[field];
    const start = f?.el.selectionStart ?? value.length;
    const end = f?.el.selectionEnd ?? value.length;
    setField(field, value.slice(0, start) + token + value.slice(end));
    requestAnimationFrame(() => {
      if (!f) return;
      f.el.focus();
      const pos = start + token.length;
      f.el.setSelectionRange(pos, pos);
    });
  };

  const onSave = async () => {
    for (const w of whos) {
      if (!texts[w]?.title.trim() || !texts[w]?.body.trim()) {
        toast.error(`${WHO_LABEL[w]}: title and message are required`);
        setWho(w);
        return;
      }
    }
    try {
      await save({
        events: { [ev.key]: buildEventPatch(ev, { templates: texts as NotifyEvent["templates"] }) },
      }).unwrap();
      toast.success("Text saved");
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the text"));
    }
  };

  const onTest = async () => {
    try {
      const row = await sendTest({ event: ev.key, channel: testChannel }).unwrap();
      if (row?.status === "skipped" || row?.status === "failed") {
        toast.error(`Test not sent${row.reason ? `: ${row.reason.replace(/_/g, " ")}` : ""}`);
      } else {
        toast.success(`Test sent to you by ${testChannel === "dashboard" ? "the bell" : testChannel}`);
      }
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not send the test"));
    }
  };

  const fieldProps = (field: "title" | "body") => ({
    onFocus: (e: React.FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      focused.current = { field, el: e.currentTarget };
    },
  });

  return createPortal(
    <div className="fixed inset-0 bg-ink/50 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0" onClick={() => !saving && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-text-title"
        className="relative bg-white rounded-2xl shadow-lg max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-line-2 shrink-0 flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h3 id="event-text-title" className="text-lg font-semibold text-ink">
              Edit text
            </h3>
            <p className="text-sm text-ink-3 mt-0.5">
              {ev.label} · <span className="text-ink-4">{ev.ids.join(", ")}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="p-1.5 rounded-lg text-ink-4 hover:text-ink hover:bg-bg transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {whos.length > 1 && (
            <div className="flex gap-1 border-b border-line-2" role="tablist">
              {whos.map((w) => (
                <button
                  key={w}
                  type="button"
                  role="tab"
                  aria-selected={who === w}
                  onClick={() => setWho(w)}
                  className={`px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
                    who === w
                      ? "border-primary text-primary"
                      : "border-transparent text-ink-3 hover:text-ink"
                  }`}
                >
                  {WHO_LABEL[w]}
                </button>
              ))}
            </div>
          )}
          {whos.length === 1 && (
            <p className="text-xs font-semibold text-ink-3">Text for {WHO_LABEL[who]}</p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-4">
              <label className="block">
                <span className="text-xs font-semibold text-ink-3">Title</span>
                <input
                  value={current.title}
                  maxLength={140}
                  onChange={(e) => setField("title", e.target.value)}
                  {...fieldProps("title")}
                  className={`${inputClass} mt-1.5`}
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-ink-3">Message</span>
                <textarea
                  value={current.body}
                  maxLength={1000}
                  rows={5}
                  onChange={(e) => setField("body", e.target.value)}
                  {...fieldProps("body")}
                  className="mt-1.5 w-full px-3 py-2 text-sm bg-white border border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none resize-none"
                />
              </label>
              <div>
                <p className="text-xs font-semibold text-ink-3">Variables</p>
                <p className="text-xs text-ink-4 mt-0.5">Click to insert where the cursor is.</p>
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {variables.map((v) => (
                    <button
                      key={v}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => insertVar(v)}
                      className="rounded-lg border border-line bg-bg px-2 py-1 font-mono text-xs text-ink-2 hover:border-primary/40 hover:text-primary"
                    >
                      {`{{${v}}}`}
                    </button>
                  ))}
                </div>
              </div>
              {def && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={RotateCcw}
                  disabled={current.title === def.title && current.body === def.body}
                  onClick={() => setTexts((t) => ({ ...t, [who]: { ...def } }))}
                >
                  Reset to default
                </Button>
              )}
            </div>

            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <p className="text-xs font-semibold text-ink-3">Preview (sample values)</p>
                {previewing && <Loader2 size={12} className="animate-spin text-ink-4" />}
              </div>
              {previewError ? (
                <p className="text-xs text-urgent">{previewError}</p>
              ) : preview ? (
                <div className="space-y-3">
                  <div className="rounded-xl border border-line-2 bg-bg p-3">
                    <p className="text-xs font-semibold text-ink-4">App / bell</p>
                    <p className="text-sm font-semibold text-ink mt-1">{preview.title}</p>
                    <p className="text-sm text-ink-2 mt-0.5 whitespace-pre-wrap">{preview.body}</p>
                  </div>
                  <div className="rounded-xl border border-line-2 bg-bg p-3">
                    <p className="text-xs font-semibold text-ink-4">Email subject</p>
                    <p className="text-sm text-ink mt-1">{preview.emailSubject}</p>
                  </div>
                  <div className="rounded-xl border border-line-2 bg-bg p-3">
                    <p className="text-xs font-semibold text-ink-4">
                      SMS ({preview.sms.length} characters)
                    </p>
                    <p className="text-sm text-ink-2 mt-1 whitespace-pre-wrap">{preview.sms}</p>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-ink-4">Loading preview…</p>
              )}

              <div className="pt-3 border-t border-line-2">
                <p className="text-xs font-semibold text-ink-3">Send me a test</p>
                <p className="text-xs text-ink-4 mt-0.5">Uses the saved text, sent only to you.</p>
                <div className="flex gap-2 mt-2">
                  <select
                    aria-label="Test channel"
                    value={testChannel}
                    onChange={(e) => setTestChannel(e.target.value as typeof testChannel)}
                    className={`${selectClass} flex-1`}
                  >
                    {TEST_CHANNELS.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <Button variant="outline" icon={Send} disabled={testing} onClick={onTest}>
                    {testing ? "Sending…" : "Send test"}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line-2 flex justify-end gap-3 shrink-0">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
            Cancel
          </Button>
          <Button type="button" onClick={onSave} disabled={saving}>
            {saving && <Loader2 size={16} className="animate-spin" />}
            Save text
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
