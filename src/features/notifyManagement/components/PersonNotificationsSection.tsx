import { Bell, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import {
  useGetUserNotifyPreferencesQuery,
  useUpdateUserNotifyPreferencesMutation,
  type NotifyPreferencesPatch,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { Switch, formatWhen } from "../shared";

/**
 * QA-14: staff record a rider's / driver's notification choice here, because
 * the apps cannot show Email / SMS switches.
 */
export const PersonNotificationsSection = ({
  userId,
  who = "rider",
}: {
  userId?: string;
  who?: "rider" | "driver";
}) => {
  const { data: prefs, isLoading, isError } = useGetUserNotifyPreferencesQuery(userId ?? "", {
    skip: !userId,
  });
  const [update, { isLoading: saving }] = useUpdateUserNotifyPreferencesMutation();

  if (!userId) return null;

  const patch = async (body: NotifyPreferencesPatch, ok: string) => {
    try {
      await update({ userId, body }).unwrap();
      toast.success(ok);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save the notification choice"));
    }
  };

  const smsNote = !prefs
    ? ""
    : !prefs.hasPhone
      ? `Add a valid mobile number to this ${who} to record text consent.`
      : prefs.smsConsent.granted
        ? `Agreed to text messages on ${formatWhen(prefs.smsConsent.at)}.`
        : `Turn on only when the ${who} agreed to receive text messages.`;

  return (
    <div className="bg-white border border-line-2 rounded-2xl p-6">
      <div className="flex items-center gap-2 mb-4">
        <Bell size={16} className="text-ink-4" />
        <h3 className="text-base font-bold text-ink flex-1">Notifications</h3>
        {saving && <Loader2 size={14} className="animate-spin text-ink-4" />}
      </div>

      {isLoading ? (
        <p className="text-xs text-ink-4">Loading…</p>
      ) : isError || !prefs ? (
        <p className="text-xs text-urgent">Could not load notification choices.</p>
      ) : (
        <div className="divide-y divide-line-2">
          <div className="flex items-center justify-between gap-6 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Email</p>
              <p className="text-xs text-ink-4 mt-0.5">
                Trip, reminder and payment emails. Account and security emails are always sent.
              </p>
            </div>
            <Switch
              label="Email"
              on={prefs.email}
              disabled={saving}
              onChange={(v) => patch({ email: v }, v ? "Email turned on" : "Email turned off")}
            />
          </div>
          <div className="flex items-center justify-between gap-6 py-3">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Text messages (SMS)</p>
              <p className="text-xs text-ink-4 mt-0.5">{smsNote}</p>
              {!prefs.smsAvailable && (
                <p className="text-xs text-warning mt-0.5">
                  Text messages are off until the SMS provider is set up.
                </p>
              )}
            </div>
            <Switch
              label="Text message consent"
              on={prefs.smsConsent.granted}
              disabled={saving || (!prefs.hasPhone && !prefs.smsConsent.granted)}
              onChange={(v) =>
                patch({ sms: v }, v ? "Text consent recorded" : "Text consent withdrawn")
              }
            />
          </div>
          {prefs.mandatoryNote && (
            <p className="pt-3 text-xs text-ink-4">{prefs.mandatoryNote}</p>
          )}
        </div>
      )}
    </div>
  );
};
