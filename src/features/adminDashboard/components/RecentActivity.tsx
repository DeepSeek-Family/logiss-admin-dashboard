import { Activity } from "lucide-react";
import { Card, Badge, Button } from "@/shared/components/ui";
import { useGetTripActivitiesQuery } from "@/redux/api/tripActivityApi";
import { Loader } from "@/shared/Lodder";
import { timeAgo } from "@/utils/helpers";
import { ROUTES } from "@/constants/routes";
import {
  tripActivityMeta,
  tripActivityPeople,
} from "@/features/adminDashboard/utils/tripActivityHelpers";

interface RecentActivityProps {
  onNavigate: (path: string) => void;
}

const PREVIEW_LIMIT = 5;
/** New trip steps show up without a reload. */
const POLL_MS = 30_000;

export const RecentActivity = ({ onNavigate }: RecentActivityProps) => {
  const { data, isLoading, isError, refetch } = useGetTripActivitiesQuery(
    { page: 1, limit: PREVIEW_LIMIT },
    { pollingInterval: POLL_MS },
  );

  const activities = data?.data ?? [];
  const openAll = () => onNavigate(ROUTES.recentActivities);

  return (
    <Card className="p-6 border-line-2 shadow-sm">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-ink flex items-center gap-2">
          <Activity size={16} className="text-accent" /> Recent Activity
        </h3>
        <button
          type="button"
          onClick={openAll}
          className="text-xs font-medium text-primary hover:underline"
        >
          View all
        </button>
      </div>

      {isLoading ? (
        <Loader message="Loading recent activity..." />
      ) : isError ? (
        <div className="flex flex-col items-center justify-center gap-3 py-10">
          <p className="text-sm text-ink-4">Could not load recent activity.</p>
          <Button variant="primary" size="sm" onClick={() => refetch()}>
            Retry
          </Button>
        </div>
      ) : activities.length === 0 ? (
        <div className="flex items-center justify-center py-10">
          <p className="text-sm text-ink-4">No trip activity yet.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {activities.map((activity) => {
            const meta = tripActivityMeta(activity.type);
            const Icon = meta.icon;
            return (
              <div
                key={activity._id}
                role="button"
                tabIndex={0}
                onClick={openAll}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    openAll();
                  }
                }}
                className="flex items-center justify-between p-3 bg-bg hover:bg-line-2 transition-colors rounded-xl cursor-pointer border border-transparent hover:border-line-2"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${meta.tone}`}
                  >
                    <Icon size={15} aria-hidden />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-ink truncate">
                      {meta.label}
                      <span className="ml-1.5 font-mono text-ink-4">#{activity.tripNo}</span>
                    </p>
                    <p className="text-xs text-ink-4 truncate">{tripActivityPeople(activity)}</p>
                  </div>
                </div>
                <Badge variant="neutral" className="shrink-0 ml-3 normal-case">
                  {timeAgo(activity.occurredAt)}
                </Badge>
              </div>
            );
          })}
        </div>
      )}
    </Card>
  );
};
