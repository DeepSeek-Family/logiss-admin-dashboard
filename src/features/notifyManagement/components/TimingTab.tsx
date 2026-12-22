import { useEffect, useMemo, useState } from "react";
import { Clock, Loader2, Plus, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Card, NumberInput } from "@/shared/components/ui";
import {
  useUpdateNotifySettingsMutation,
  type NotifyCatalog,
  type WillCallLimit,
} from "@/redux/api/notifyApi";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { inputClass, selectClass } from "../shared";

const TIMING_FIELDS: { key: string; label: string; unit: string; help: string; max?: number }[] = [
  {
    key: "reminderDayBeforeHours",
    label: "Day-before reminder",
    unit: "hours before pickup",
    help: "N-28: reminder to the rider ahead of the trip.",
  },
  {
    key: "reminderHourBeforeMinutes",
    label: "Hour-before reminder",
    unit: "minutes before pickup",
    help: "N-29: short reminder just before pickup.",
  },
  {
    key: "unassignedMinutesBeforePickup",
    label: "Trip still unassigned",
    unit: "minutes before pickup",
    help: "N-26: alert dispatch when no driver is assigned yet.",
  },
  {
    key: "driverLateMinutes",
    label: "Driver running late",
    unit: "minutes late",
    help: "N-49: alert when the driver is this late for pickup.",
  },
  {
    key: "missedWindowMinutes",
    label: "Missed pickup window",
    unit: "minutes after pickup time",
    help: "N-50: alert when the pickup window has passed.",
  },
  {
    key: "willCallResponseMinutes",
    label: "Will Call response (default)",
    unit: "minutes",
    help: "N-61: time to send a driver after a Will Call; per Funding Source below.",
  },
  {
    key: "ackEscalationMinutes",
    label: "Escalate unacknowledged urgent alerts",
    unit: "minutes",
    help: "An urgent alert nobody acknowledged goes to admins after this time.",
  },
  {
    key: "sameDayHours",
    label: "Same-day booking",
    unit: "hours before pickup",
    help: "N-19: a booking made this close to pickup counts as same day.",
  },
  {
    key: "dailySummaryHour",
    label: "Daily summary",
    unit: "hour of day (0–23)",
    help: "Business time when the daily summary is sent.",
    max: 23,
  },
  {
    key: "unresolvedCheckHour",
    label: "Unresolved check",
    unit: "hour of day (0–23)",
    help: "Business time when open issues are checked.",
    max: 23,
  },
  {
    key: "eligibilityExpiryDays",
    label: "Eligibility expiring",
    unit: "days before",
    help: "N-101: warn before a rider's eligibility ends.",
  },
  {
    key: "outstandingPaymentDays",
    label: "Outstanding payment",
    unit: "days unpaid",
    help: "N-69: reminder for a co-pay still unpaid.",
  },
  {
    key: "vehicleExpiryDays",
    label: "Vehicle document expiring",
    unit: "days before",
    help: "N-87: warn before a vehicle document expires.",
  },
  {
    key: "lowRatingThreshold",
    label: "Low rating",
    unit: "stars or fewer",
    help: "N-93: alert when a trip is rated at or below this.",
    max: 5,
  },
];

export const TimingTab = ({ catalog }: { catalog: NotifyCatalog }) => {
  const [timing, setTiming] = useState(catalog.settings.timing);
  const [limits, setLimits] = useState<WillCallLimit[]>(catalog.settings.willCallLimits);
  const [save, { isLoading }] = useUpdateNotifySettingsMutation();
  const { data: countiesRes, isLoading: countiesLoading } = useGetCountyNamesQuery();
  const counties = useMemo(
    () =>
      [...(countiesRes?.data ?? [])].sort((a, b) =>
        String(a.name).localeCompare(String(b.name)),
      ),
    [countiesRes],
  );
  const countyName = (id: string) => counties.find((c) => c._id === id)?.name ?? "Unknown";

  useEffect(() => {
    setTiming(catalog.settings.timing);
    setLimits(catalog.settings.willCallLimits);
  }, [catalog.settings.timing, catalog.settings.willCallLimits]);

  const [newCounty, setNewCounty] = useState("");
  const [newMinutes, setNewMinutes] = useState(catalog.settings.timing.willCallResponseMinutes ?? 60);
  const unused = counties.filter((c) => !limits.some((l) => String(l.countyId) === c._id));

  const extraKeys = Object.keys(timing).filter((k) => !TIMING_FIELDS.some((f) => f.key === k));
  const fields = [
    ...TIMING_FIELDS.filter((f) => f.key in timing),
    ...extraKeys.map((k) => ({ key: k, label: k, unit: "", help: "", max: undefined })),
  ];

  const onSave = async () => {
    try {
      // Only what changed, so a page opened earlier can't put back old values.
      const saved = catalog.settings.timing as Record<string, number>;
      const changedTiming = Object.fromEntries(
        Object.entries(timing).filter(([k, v]) => saved[k] !== v),
      ) as typeof timing;
      const limitsChanged =
        JSON.stringify(limits) !== JSON.stringify(catalog.settings.willCallLimits ?? []);
      await save({
        ...(Object.keys(changedTiming).length ? { timing: changedTiming } : {}),
        ...(limitsChanged ? { willCallLimits: limits } : {}),
      }).unwrap();
      toast.success("Timing saved");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Could not save timing"));
    }
  };

  return (
    <div className="space-y-4">
      <Card className="p-6">
        <div className="flex items-center gap-3 mb-5">
          <div className="w-9 h-9 bg-accent-light rounded-xl flex items-center justify-center text-accent shrink-0">
            <Clock size={17} />
          </div>
          <div>
            <p className="text-sm font-medium text-ink">Timers</p>
            <p className="text-xs text-ink-4 mt-0.5">Set a timer to 0 to turn it off.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
          {fields.map((f) => (
            <label key={f.key} className="block">
              <span className="text-xs font-semibold text-ink-3">{f.label}</span>
              <div className="flex items-center gap-2 mt-1.5">
                <NumberInput
                  min={0}
                  max={f.max ?? 100000}
                  value={timing[f.key] ?? 0}
                  onValueChange={(v) =>
                    setTiming((t) => ({
                      ...t,
                      [f.key]: Math.max(0, Math.min(f.max ?? 100000, Math.round(v))),
                    }))
                  }
                  className={`${inputClass} w-28`}
                />
                <span className="text-xs text-ink-4">{f.unit}</span>
                {timing[f.key] === 0 && <span className="text-xs text-warning">Off</span>}
              </div>
              {f.help && <p className="text-xs text-ink-4 mt-1">{f.help}</p>}
            </label>
          ))}
        </div>
      </Card>

      <Card className="p-6">
        <p className="text-sm font-medium text-ink">Will Call limit per Funding Source</p>
        <p className="text-xs text-ink-4 mt-0.5">
          N-61: minutes to send a driver after a Will Call. Funding Sources not listed use the
          default ({timing.willCallResponseMinutes ?? 0} min).
        </p>

        <div className="mt-4 divide-y divide-line-2 border border-line-2 rounded-xl">
          {limits.length === 0 && (
            <p className="px-4 py-3 text-xs text-ink-4">No Funding Source limits yet.</p>
          )}
          {limits.map((l) => (
            <div key={String(l.countyId)} className="flex items-center gap-3 px-4 py-2.5">
              <span className="flex-1 text-sm text-ink">{countyName(String(l.countyId))}</span>
              <NumberInput
                min={1}
                value={l.minutes}
                aria-label="Minutes"
                onValueChange={(v) =>
                  setLimits((ls) =>
                    ls.map((x) =>
                      x.countyId === l.countyId ? { ...x, minutes: Math.max(1, Math.round(v)) } : x,
                    ),
                  )
                }
                className={`${inputClass} w-24`}
              />
              <span className="text-xs text-ink-4">min</span>
              <button
                type="button"
                aria-label="Remove"
                onClick={() => setLimits((ls) => ls.filter((x) => x.countyId !== l.countyId))}
                className="p-1.5 rounded-lg text-ink-4 hover:text-urgent hover:bg-urgent-light/50"
              >
                <Trash2 size={15} />
              </button>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-3">
          <select
            aria-label="Funding Source"
            value={newCounty}
            disabled={countiesLoading}
            onChange={(e) => setNewCounty(e.target.value)}
            className={`${selectClass} flex-1 min-w-48`}
          >
            <option value="">{countiesLoading ? "Loading…" : "Choose a Funding Source"}</option>
            {unused.map((c) => (
              <option key={c._id} value={c._id}>
                {c.name}
              </option>
            ))}
          </select>
          <NumberInput
            min={1}
            value={newMinutes}
            aria-label="Minutes"
            onValueChange={(v) => setNewMinutes(Math.max(1, Math.round(v)))}
            className={`${inputClass} w-24`}
          />
          <span className="text-xs text-ink-4">min</span>
          <Button
            variant="outline"
            icon={Plus}
            disabled={!newCounty}
            onClick={() => {
              setLimits((ls) => [...ls, { countyId: newCounty, minutes: newMinutes }]);
              setNewCounty("");
            }}
          >
            Add
          </Button>
        </div>
      </Card>

      <div className="flex justify-end">
        <Button variant="primary" disabled={isLoading} onClick={onSave}>
          {isLoading && <Loader2 size={14} className="animate-spin" />}
          Save timing
        </Button>
      </div>
    </div>
  );
};
