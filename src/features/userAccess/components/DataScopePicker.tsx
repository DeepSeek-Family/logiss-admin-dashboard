import { useMemo } from "react";
import { Check, Database } from "lucide-react";
import { useGetCountyNamesQuery, useGetPayersQuery } from "@/redux/api/coverageApi";
import type { IDataScope } from "@/redux/api/dispatcherManagementApi";

interface DataScopePickerProps {
  /** null = not chosen yet (inviting someone): neither option is marked. */
  value: IDataScope | null;
  onChange: (next: IDataScope) => void;
  disabled?: boolean;
}

const toggleId = (list: string[] | undefined, id: string) =>
  (list ?? []).includes(id) ? (list ?? []).filter((x) => x !== id) : [...(list ?? []), id];

const CheckRow = ({
  on,
  locked,
  label,
  hint,
  onClick,
  disabled,
}: {
  on: boolean;
  locked?: boolean;
  label: string;
  hint?: string;
  onClick: () => void;
  disabled?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || locked}
    className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors disabled:cursor-default ${on ? "border-primary/30 bg-primary-tint/20" : "border-line-2 bg-white hover:bg-bg"}`}
  >
    <span
      className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${on ? (locked ? "bg-primary/40 border-primary/40 text-white" : "bg-primary border-primary text-white") : "border-line-2 bg-white"}`}
    >
      {on && <Check size={11} strokeWidth={3} />}
    </span>
    <span className={`text-xs font-medium ${on ? "text-ink font-semibold" : "text-ink-3"}`}>
      {label}
    </span>
    {hint ? <span className="ml-auto text-xs text-ink-4 text-right">{hint}</span> : null}
  </button>
);

/**
 * QA-17: which Funding Sources' data a staff user sees. "All data", or a mix
 * of organizations (all their Funding Sources), single Funding Sources and
 * private pay. The server refuses anything wider than the signed-in user's own
 * scope; the lists here already only hold what the signed-in user can see.
 */
export const DataScopePicker = ({ value: chosen, onChange, disabled }: DataScopePickerProps) => {
  const value: Partial<IDataScope> = chosen ?? {};
  const { data: payersRes, isLoading: payersLoading } = useGetPayersQuery();
  const { data: countiesRes, isLoading: countiesLoading } = useGetCountyNamesQuery();
  const payers = payersRes?.data ?? [];
  const counties = useMemo(
    () => [...(countiesRes?.data ?? [])].sort((a, b) => (a.name ?? "").localeCompare(b.name ?? "")),
    [countiesRes],
  );
  const payerName = (id?: string) => payers.find((p) => p._id === id)?.name;

  // Funding Sources reached through a ticked organization.
  const viaOrg = new Set(
    counties.filter((c) => c.payersId && value.payerIds?.includes(c.payersId)).map((c) => c._id),
  );
  // Only organizations that pay for at least one Funding Source matter here.
  const orgsWithSources = payers.filter((p) => counties.some((c) => c.payersId === p._id));

  const set = (patch: Partial<IDataScope>) => onChange({ ...value, ...patch } as IDataScope);
  const restricted = value.all === false;

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Database size={14} className="text-primary" />
        <span className="text-xs font-semibold text-ink-3">Data scope</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {[
          { all: true, label: "All data", hint: "Every Funding Source" },
          { all: false, label: "Only selected", hint: "Organizations / Funding Sources" },
        ].map((opt) => (
          <button
            key={String(opt.all)}
            type="button"
            aria-pressed={Boolean(opt.all ? chosen && !restricted : restricted)}
            disabled={disabled}
            onClick={() =>
              set(
                opt.all
                  ? { all: true }
                  : { all: false, payerIds: value.payerIds ?? [], countyIds: value.countyIds ?? [] },
              )
            }
            className={`text-left px-3 py-2 rounded-xl border transition-colors ${(opt.all ? chosen && !restricted : restricted) ? "border-primary bg-primary/5" : "border-line-2 bg-white hover:bg-bg"}`}
          >
            <span className="block text-sm font-semibold text-ink">{opt.label}</span>
            <span className="block text-xs text-ink-4">{opt.hint}</span>
          </button>
        ))}
      </div>

      {restricted ? (
        <div className="space-y-3">
          <p className="text-xs text-ink-4">
            This user sees only riders, bookings, approved lists and finance of what is ticked.
            Drivers and fleet are shared. System Logs need all data.
          </p>
          {payersLoading || countiesLoading ? (
            <p className="text-xs text-ink-4">Loading…</p>
          ) : (
            <>
              {orgsWithSources.length > 0 && (
                <div>
                  <p className="text-xs font-bold text-ink-3 uppercase tracking-wide mb-1.5">
                    Organizations
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {orgsWithSources.map((p) => (
                      <CheckRow
                        key={p._id}
                        on={Boolean(value.payerIds?.includes(p._id))}
                        label={p.name}
                        hint={`${counties.filter((c) => c.payersId === p._id).length} Funding Source(s)`}
                        disabled={disabled}
                        onClick={() => set({ payerIds: toggleId(value.payerIds, p._id) })}
                      />
                    ))}
                  </div>
                </div>
              )}
              <div>
                <p className="text-xs font-bold text-ink-3 uppercase tracking-wide mb-1.5">
                  Funding Sources
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {counties.map((c) => (
                    <CheckRow
                      key={c._id}
                      on={viaOrg.has(c._id) || Boolean(value.countyIds?.includes(c._id))}
                      locked={viaOrg.has(c._id)}
                      label={c.name || "Unnamed Funding Source"}
                      hint={
                        viaOrg.has(c._id)
                          ? `via ${payerName(c.payersId) ?? "organization"}`
                          : payerName(c.payersId)
                      }
                      disabled={disabled}
                      onClick={() => set({ countyIds: toggleId(value.countyIds, c._id) })}
                    />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <CheckRow
                  on={Boolean(value.includePrivatePay)}
                  label="Private pay"
                  hint="No Funding Source"
                  disabled={disabled}
                  onClick={() => set({ includePrivatePay: !value.includePrivatePay })}
                />
              </div>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
};

/** True when a restricted scope has nothing ticked (the server refuses it). */
export const isEmptyDataScope = (scope: IDataScope) =>
  scope.all === false &&
  !scope.payerIds?.length &&
  !scope.countyIds?.length &&
  !scope.includePrivatePay;

/** One-line summary for tables and the read-only view. */
export const describeDataScope = (
  scope: IDataScope | undefined,
  names: { payers: Map<string, string>; counties: Map<string, string> },
): string => {
  if (!scope || scope.all !== false) return "All data";
  const parts = [
    ...(scope.payerIds ?? []).map((id) => names.payers.get(id) ?? "Organization"),
    ...(scope.countyIds ?? []).map((id) => names.counties.get(id) ?? "Funding Source"),
    ...(scope.includePrivatePay ? ["Private pay"] : []),
  ];
  return parts.join(", ") || "Nothing";
};

/** Name lookups for describeDataScope. */
export const useDataScopeNames = () => {
  const { data: payersRes } = useGetPayersQuery();
  const { data: countiesRes } = useGetCountyNamesQuery();
  return useMemo(
    () => ({
      payers: new Map((payersRes?.data ?? []).map((p) => [p._id, p.name])),
      counties: new Map((countiesRes?.data ?? []).map((c) => [c._id, c.name ?? "Funding Source"])),
    }),
    [payersRes, countiesRes],
  );
};
