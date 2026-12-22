import { Bell, Info, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { Card } from "@/shared/components/ui";
import {
  useGetNotifyPreferencesQuery,
  useUpdateNotifyPreferencesMutation,
  type NotifyPreferencesPatch,
  type PrefChannel,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { Switch, categoryLabel, formatWhen } from "@/features/notifyManagement/shared";

const COLUMNS: { key: PrefChannel; label: string }[] = [
  { key: "email", label: "Email" },
  { key: "push", label: "Push" },
];

/** QA-14: the signed-in staff member's own notification choices. */
export const NotificationPrefsCard = () => {
  const { data: prefs, isLoading, isError } = useGetNotifyPreferencesQuery();
  const [update, { isLoading: saving }] = useUpdateNotifyPreferencesMutation();

  const patch = async (body: NotifyPreferencesPatch, ok?: string) => {
    try {
      await update(body).unwrap();
      if (ok) toast.success(ok);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save your notification choices"));
    }
  };

  const smsBlocked = prefs ? !prefs.hasPhone || !prefs.smsAvailable : true;
  const smsNote = !prefs
    ? ""
    : !prefs.smsAvailable
      ? "Text messages are off until the SMS provider is set up."
      : !prefs.hasPhone
        ? "Add a valid mobile number to your profile to get text messages."
        : prefs.smsConsent.granted
          ? `You agreed to texts on ${formatWhen(prefs.smsConsent.at)}. Reply STOP to any text to stop.`
          : "Turn on to agree to receive text messages. Message and data rates may apply.";

  return (
    <Card className="p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-9 h-9 bg-accent-light rounded-xl flex items-center justify-center text-accent shrink-0">
          <Bell size={17} />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-ink">Notification preferences</p>
          <p className="text-xs text-ink-4 mt-0.5">Choose how you hear about each kind of event</p>
        </div>
        {saving && <Loader2 size={16} className="animate-spin text-ink-4" />}
      </div>

      {isLoading ? (
        <p className="text-xs text-ink-4">Loading…</p>
      ) : isError || !prefs ? (
        <p className="text-xs text-urgent">Could not load your notification preferences.</p>
      ) : (
        <div className="space-y-5">
          <div className="border border-line-2 rounded-xl overflow-hidden">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-bg border-b border-line-2 text-xs font-semibold text-ink-4">
                  <th className="px-4 py-2.5">Category</th>
                  {COLUMNS.map((c) => (
                    <th key={c.key} className="px-4 py-2.5 text-center w-24">
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {prefs.categories.map((cat) => (
                  <tr key={cat} className="text-sm">
                    <td className="px-4 py-2.5 text-ink-2">{categoryLabel(cat)}</td>
                    {COLUMNS.map((c) => {
                      const on = prefs.channels[c.key]?.[cat] !== false;
                      return (
                        <td key={c.key} className="px-4 py-2.5">
                          <div className="flex justify-center">
                            <Switch
                              label={`${c.label}: ${categoryLabel(cat)}`}
                              on={on}
                              disabled={saving}
                              onChange={(v) => patch({ channels: { [c.key]: { [cat]: v } } })}
                            />
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between gap-6">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Text messages (SMS)</p>
              <p className="text-xs text-ink-4 mt-0.5">{smsNote}</p>
            </div>
            <Switch
              label="Text messages"
              on={prefs.smsConsent.granted}
              disabled={saving || (smsBlocked && !prefs.smsConsent.granted)}
              onChange={(v) =>
                patch({ sms: v }, v ? "Text messages turned on" : "Text messages turned off")
              }
            />
          </div>

          {prefs.mandatoryNote && (
            <div className="flex items-start gap-2 text-xs text-ink-3 bg-bg p-3 rounded-xl border border-line-2">
              <Info size={13} className="mt-0.5 shrink-0" /> {prefs.mandatoryNote}
            </div>
          )}
        </div>
      )}
    </Card>
  );
};
