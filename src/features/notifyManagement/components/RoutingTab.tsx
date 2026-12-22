import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, FlaskConical, Loader2, Mail, Phone } from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button, Card } from "@/shared/components/ui";
import {
  useUpdateNotifySettingsMutation,
  type NotifyCatalog,
  type NotifyRouting,
  type NotifyTestMode,
} from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { ListEditor, Switch } from "../shared";

const EMAIL_LISTS: { key: keyof NotifyRouting; label: string; hint: string }[] = [
  { key: "dispatchEmails", label: "Dispatch emails", hint: "Trip and operations alerts." },
  { key: "adminEmails", label: "Admin emails", hint: "Escalations and account matters." },
  { key: "financeEmails", label: "Finance emails", hint: "Payments and refunds." },
  { key: "systemEmails", label: "System emails", hint: "Errors and provider problems." },
];

const PHONE_LISTS: { key: keyof NotifyRouting; label: string; hint: string }[] = [
  { key: "dispatchPhones", label: "Dispatch phones", hint: "Urgent texts to dispatch." },
  { key: "adminPhones", label: "Admin phones", hint: "Urgent texts to admins." },
];

const ProviderRow = ({ ok, label, offText }: { ok: boolean; label: string; offText: string }) => (
  <div className="flex items-start gap-2 text-sm">
    {ok ? (
      <CheckCircle2 size={16} className="text-accent mt-0.5 shrink-0" />
    ) : (
      <AlertTriangle size={16} className="text-warning mt-0.5 shrink-0" />
    )}
    <div>
      <p className="font-semibold text-ink">{label}</p>
      <p className="text-xs text-ink-4">{ok ? "Set up" : offText}</p>
    </div>
  </div>
);

export const RoutingTab = ({ catalog }: { catalog: NotifyCatalog }) => {
  const [routing, setRouting] = useState<NotifyRouting>(catalog.settings.routing);
  const [testMode, setTestMode] = useState<NotifyTestMode>(catalog.settings.testMode);
  const [save, { isLoading }] = useUpdateNotifySettingsMutation();
  const { providers } = catalog;

  useEffect(() => {
    setRouting(catalog.settings.routing);
    setTestMode(catalog.settings.testMode);
  }, [catalog.settings.routing, catalog.settings.testMode]);

  const onSave = async () => {
    if (testMode.enabled && testMode.emails.length === 0 && testMode.phones.length === 0) {
      toast.error("Add a test email or phone, or turn test mode off.");
      return;
    }
    try {
      // Only lists / switches that changed (a stale page can't undo others).
      const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
      const savedRouting = catalog.settings.routing as unknown as Record<string, unknown>;
      const changedRouting = Object.fromEntries(
        Object.entries(routing).filter(([k, v]) => !same(v, savedRouting[k])),
      ) as typeof routing;
      const savedTest = catalog.settings.testMode as unknown as Record<string, unknown>;
      const changedTest = Object.fromEntries(
        Object.entries(testMode).filter(([k, v]) => !same(v, savedTest[k])),
      ) as typeof testMode;
      await save({
        ...(Object.keys(changedRouting).length ? { routing: changedRouting } : {}),
        ...(Object.keys(changedTest).length ? { testMode: changedTest } : {}),
      }).unwrap();
      toast.success("Routing saved");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save routing"));
    }
  };

  const setList = (key: keyof NotifyRouting) => (next: string[]) =>
    setRouting((r) => ({ ...r, [key]: next }));

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <p className="text-sm font-medium text-ink mb-4">Providers</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <ProviderRow
            ok={providers.sms}
            label="Text messages (SMS)"
            offText="Text messages are off until the SMS provider is set up."
          />
          <ProviderRow ok={providers.email} label="Email" offText="Email server is not set up." />
          <ProviderRow
            ok={providers.dispatchEmail}
            label="Dispatch mailbox"
            offText="No default dispatch email; the lists below are used."
          />
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-accent-light rounded-xl flex items-center justify-center text-accent shrink-0">
            <Mail size={17} />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Staff email routing</p>
            <p className="text-xs text-ink-4 mt-0.5">
              Who gets staff emails. Only these addresses, never every employee.
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {EMAIL_LISTS.map((l) => (
            <ListEditor
              key={l.key}
              label={l.label}
              hint={l.hint}
              values={routing[l.key] ?? []}
              onChange={setList(l.key)}
              placeholder="name@example.com"
            />
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-accent-light rounded-xl flex items-center justify-center text-accent shrink-0">
            <Phone size={17} />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Staff text routing</p>
            <p className="text-xs text-ink-4 mt-0.5">
              {providers.sms
                ? "Who gets urgent staff texts."
                : "Text messages are off until the SMS provider is set up."}
            </p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PHONE_LISTS.map((l) => (
            <ListEditor
              key={l.key}
              type="tel"
              label={l.label}
              hint={l.hint}
              values={routing[l.key] ?? []}
              onChange={setList(l.key)}
              placeholder="+1 555 123 4567"
            />
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-warning-light rounded-xl flex items-center justify-center text-warning shrink-0">
            <FlaskConical size={17} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <p className="text-sm font-medium text-ink">Test mode</p>
              {testMode.enabled && <Badge variant="warning">On</Badge>}
            </div>
            <p className="text-xs text-ink-4 mt-0.5">
              While on, every email and text goes only to the test addresses below.
            </p>
          </div>
          <Switch
            label="Test mode"
            on={testMode.enabled}
            onChange={(v) => setTestMode((t) => ({ ...t, enabled: v }))}
          />
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <ListEditor
            label="Test emails"
            values={testMode.emails}
            onChange={(emails) => setTestMode((t) => ({ ...t, emails }))}
            placeholder="tester@example.com"
          />
          <ListEditor
            type="tel"
            label="Test phones"
            values={testMode.phones}
            onChange={(phones) => setTestMode((t) => ({ ...t, phones }))}
            placeholder="+1 555 123 4567"
          />
        </div>
      </Card>

      <div className="flex justify-end">
        <Button variant="primary" disabled={isLoading} onClick={onSave}>
          {isLoading && <Loader2 size={14} className="animate-spin" />}
          Save routing
        </Button>
      </div>
    </div>
  );
};
