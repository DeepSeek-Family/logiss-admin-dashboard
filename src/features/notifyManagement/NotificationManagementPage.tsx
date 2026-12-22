import { useState } from "react";
import { BellRing, Clock, History, Loader2, Route, ShieldCheck, Slash } from "lucide-react";
import { Badge, QueryFeedback } from "@/shared/components/ui";
import { useGetNotifySettingsQuery } from "@/redux/api/notifyApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { EventsTab } from "./components/EventsTab";
import { TimingTab } from "./components/TimingTab";
import { RoutingTab } from "./components/RoutingTab";
import { DeliveriesTab } from "./components/DeliveriesTab";
import { NotApplicableTab } from "./components/NotApplicableTab";

type TabKey = "events" | "timing" | "routing" | "history" | "na";

const TABS: { key: TabKey; label: string; icon: React.ElementType }[] = [
  { key: "events", label: "Events", icon: BellRing },
  { key: "timing", label: "Timing", icon: Clock },
  { key: "routing", label: "Routing & test mode", icon: Route },
  { key: "history", label: "Delivery history", icon: History },
  { key: "na", label: "Not applicable", icon: Slash },
];

/** QA-14: Super Admin settings for every notification the system sends. */
const NotificationManagement = () => {
  const [tab, setTab] = useState<TabKey>("events");
  const { data, isLoading, isError, error, refetch } = useGetNotifySettingsQuery();

  return (
    <div className="w-full max-w-6xl mx-auto pb-16 px-4 space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <h1 className="type-page-title">Notification Management</h1>
          <Badge variant="primary" className="whitespace-nowrap">
            <ShieldCheck size={11} className="inline mr-1" />
            Super Admin
          </Badge>
        </div>
        <p className="text-ink-3 font-semibold mt-1 tracking-normal">
          What is sent, to whom, by which channel, and when
        </p>
      </div>

      <div className="flex gap-1 border-b border-line-2 overflow-x-auto" role="tablist">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px whitespace-nowrap transition-colors ${
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      {isError ? (
        <QueryFeedback
          title="Could not load notification settings"
          message={apiErrorMessage(error, "Unable to fetch notification settings.")}
          onRetry={() => refetch()}
        />
      ) : isLoading || !data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : tab === "events" ? (
        <EventsTab catalog={data} />
      ) : tab === "timing" ? (
        <TimingTab catalog={data} />
      ) : tab === "routing" ? (
        <RoutingTab catalog={data} />
      ) : tab === "history" ? (
        <DeliveriesTab catalog={data} />
      ) : (
        <NotApplicableTab catalog={data} />
      )}
    </div>
  );
};

export default NotificationManagement;
