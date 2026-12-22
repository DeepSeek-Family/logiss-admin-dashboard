import { Users, Activity, AlertTriangle, Star } from "lucide-react";
import { Card } from "@/shared/components/ui";
import type { IRiderStatusCounts } from "@/redux/api/ridersApi";

interface RiderKpiStripProps {
  riders: any[];
  total?: number;
  /** Counts for the whole filtered list from the server; falls back to this page. */
  statusCounts?: IRiderStatusCounts;
}

export const RiderKpiStrip = ({ riders, total, statusCounts }: RiderKpiStripProps) => {
  const pageCount = (status: string) =>
    (riders || []).filter((r) => r?.status === status).length;
  // "Suspended" is only a local mark on this page (no server field), so keep
  // the page count when it is higher than the server's.
  const counts = statusCounts
    ? {
        active: statusCounts.active,
        suspended: Math.max(statusCounts.suspended, pageCount("suspended")),
        banned: statusCounts.banned,
      }
    : {
        active: pageCount("active"),
        suspended: pageCount("suspended"),
        banned: pageCount("banned"),
      };
  const stats = [
    {
      label: "Total Riders",
      value: total ?? (riders || []).length,
      sub: "registered accounts",
      icon: Users,
      color: "bg-primary-light text-primary",
    },
    {
      label: "Active",
      value: counts.active,
      sub: "active passengers",
      icon: Activity,
      color: "bg-accent-light text-accent",
    },
    {
      label: "Suspended",
      value: counts.suspended,
      sub: "temporarily restricted",
      icon: AlertTriangle,
      color: "bg-warning-light text-warning-dark",
    },
    {
      label: "Banned",
      value: counts.banned,
      sub: "access revoked",
      icon: Star,
      color: "bg-urgent-light text-urgent",
    },
  ];

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
      {stats.map((s) => (
        <Card key={s.label} className="p-4 flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${s.color}`}
          >
            <s.icon size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-ink-3 leading-none">{s.label}</p>
            <p className="text-xl font-semibold text-ink mt-1 leading-none tabular-nums">
              {s.value}
            </p>
            <p className="text-xs font-medium text-ink-3 mt-1">{s.sub}</p>
          </div>
        </Card>
      ))}
    </div>
  );
};
