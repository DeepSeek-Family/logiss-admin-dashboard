import { useEffect, useMemo, useState } from "react";
import { Activity, ArrowLeft, RefreshCw, RotateCcw, Search } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Badge, Button, Card, Pagination, QueryFeedback } from "@/shared/components/ui";
import {
  useGetTripActivitiesQuery,
  type TripActivitiesQueryParams,
  type TripActivityType,
} from "@/redux/api/tripActivityApi";
import { ROUTES } from "@/constants/routes";
import { timeAgo } from "@/utils/helpers";
import {
  formatActivityTime,
  TRIP_ACTIVITY_META,
  TRIP_ACTIVITY_TYPES,
  tripActivityMeta,
} from "./utils/tripActivityHelpers";

const DEFAULT_PAGE_SIZE = 20;
const POLL_MS = 30_000;

const positive = (value: string | null, fallback: number) => {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : fallback;
};

const selectClass =
  "h-10 w-full rounded-xl border border-line-2 bg-white px-3 text-xs font-medium text-ink outline-none focus:border-primary";

const RecentActivitiesPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const page = positive(searchParams.get("page"), 1);
  const limit = positive(searchParams.get("limit"), DEFAULT_PAGE_SIZE);
  const type = (searchParams.get("type") || "") as TripActivityType | "";
  const from = searchParams.get("from") || "";
  const to = searchParams.get("to") || "";
  const searchFromUrl = searchParams.get("searchTerm") || "";
  const [searchInput, setSearchInput] = useState(searchFromUrl);

  useEffect(() => setSearchInput(searchFromUrl), [searchFromUrl]);

  const updateFilters = (updates: Record<string, string | number | null>) => {
    setSearchParams((current) => {
      const next = new URLSearchParams(current);
      Object.entries(updates).forEach(([key, value]) => {
        if (value == null || value === "") next.delete(key);
        else next.set(key, String(value));
      });
      return next;
    });
  };

  useEffect(() => {
    const id = window.setTimeout(() => {
      if (searchInput.trim() === searchFromUrl) return;
      updateFilters({ searchTerm: searchInput.trim(), page: 1 });
    }, 400);
    return () => window.clearTimeout(id);
  }, [searchInput, searchFromUrl]);

  const queryParams = useMemo<TripActivitiesQueryParams>(
    () => ({ page, limit, type, from, to, searchTerm: searchFromUrl }),
    [page, limit, type, from, to, searchFromUrl],
  );

  const { data, isLoading, isFetching, isError, refetch } = useGetTripActivitiesQuery(
    queryParams,
    { pollingInterval: POLL_MS },
  );
  const activities = data?.data ?? [];
  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <button
            type="button"
            onClick={() => navigate(ROUTES.dashboard)}
            className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-ink-4 hover:text-primary"
          >
            <ArrowLeft size={13} /> Back to dashboard
          </button>
          <div className="flex items-center gap-2">
            <Activity className="text-primary" size={24} />
            <h1 className="type-page-title">Recent Activity</h1>
          </div>
          <p className="mt-1 text-sm text-ink-4">
            Every trip step as it happens: on the way, arrived, onboard, dropped off
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          icon={RefreshCw}
          disabled={isFetching}
          onClick={() => refetch()}
          className={isFetching ? "[&_svg]:animate-spin" : ""}
        >
          Refresh
        </Button>
      </div>

      {/* Quick filter chips, one per step */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => updateFilters({ type: null, page: 1 })}
          className={`rounded-full border px-3 py-1.5 text-xs font-semibold ${!type ? "border-primary bg-primary-tint text-primary" : "border-line-2 bg-white text-ink-3"}`}
        >
          All
        </button>
        {TRIP_ACTIVITY_TYPES.map((key) => {
          const meta = TRIP_ACTIVITY_META[key];
          const Icon = meta.icon;
          const active = type === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => updateFilters({ type: key, page: 1 })}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold ${active ? "border-primary bg-primary-tint text-primary" : "border-line-2 bg-white text-ink-3"}`}
            >
              <Icon size={13} /> {meta.label}
            </button>
          );
        })}
      </div>

      <Card className="overflow-hidden border-line-2 shadow-sm">
        <div className="border-b border-line-2 bg-bg/30 p-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="space-y-1">
              <span className="text-xs font-semibold text-ink-4">Search</span>
              <div className="relative">
                <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-4" />
                <input
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder="Trip #, driver or passenger"
                  className="h-10 w-full rounded-xl border border-line-2 bg-white pl-9 pr-3 text-xs text-ink outline-none focus:border-primary"
                />
              </div>
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-ink-4">From</span>
              <input
                type="date"
                value={from}
                onChange={(e) => updateFilters({ from: e.target.value, page: 1 })}
                className={selectClass}
              />
            </label>
            <label className="space-y-1">
              <span className="text-xs font-semibold text-ink-4">To</span>
              <input
                type="date"
                value={to}
                onChange={(e) => updateFilters({ to: e.target.value, page: 1 })}
                className={selectClass}
              />
            </label>
            <div className="flex items-end">
              <Button
                type="button"
                variant="outline"
                size="sm"
                icon={RotateCcw}
                className="h-10 w-full"
                onClick={() => {
                  setSearchInput("");
                  setSearchParams(new URLSearchParams({ limit: String(DEFAULT_PAGE_SIZE) }));
                }}
              >
                Reset filters
              </Button>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-5" aria-label="Loading activity">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-14 animate-pulse rounded-xl bg-bg" />
            ))}
          </div>
        ) : isError ? (
          <QueryFeedback
            title="Unable to load activity"
            message="Recent activity could not be loaded. Please try again."
            onRetry={refetch}
          />
        ) : activities.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-16 text-center">
            <Activity size={42} className="mb-3 text-ink-4/30" />
            <h2 className="text-base font-semibold text-ink">No activity found</h2>
            <p className="mt-1 text-sm text-ink-4">Try adjusting or resetting the filters.</p>
          </div>
        ) : (
          <>
            <div className={`overflow-x-auto ${isFetching ? "opacity-60" : ""}`}>
              <table className="w-full min-w-[900px] text-left">
                <thead className="bg-bg">
                  <tr>
                    <th className="px-4 py-3 type-th">Time</th>
                    <th className="px-4 py-3 type-th">Activity</th>
                    <th className="px-4 py-3 type-th">Trip #</th>
                    <th className="px-4 py-3 type-th">Driver</th>
                    <th className="px-4 py-3 type-th">Passenger</th>
                    <th className="px-4 py-3 type-th">Scheduled</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2">
                  {activities.map((a) => {
                    const meta = tripActivityMeta(a.type);
                    const Icon = meta.icon;
                    return (
                      <tr key={a._id} className="hover:bg-primary-tint/20">
                        <td className="whitespace-nowrap px-4 py-3">
                          <p className="text-xs font-medium text-ink">
                            {formatActivityTime(a.occurredAt)}
                          </p>
                          <p className="text-xs text-ink-4">{timeAgo(a.occurredAt)}</p>
                        </td>
                        <td className="px-4 py-3">
                          <Badge variant={meta.variant} className="gap-1">
                            <Icon size={12} className="mr-1" aria-hidden />
                            {meta.label}
                          </Badge>
                        </td>
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            title="Show this trip's steps"
                            onClick={() =>
                              updateFilters({ searchTerm: a.tripNo, type: null, page: 1 })
                            }
                            className="font-mono text-xs font-semibold text-primary hover:underline"
                          >
                            #{a.tripNo}
                          </button>
                        </td>
                        <td className="px-4 py-3 text-xs text-ink-2">{a.driverName || "—"}</td>
                        <td className="px-4 py-3 text-xs text-ink-2">{a.riderName || "—"}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-3">
                          {[a.serviceDate, a.pickupTime].filter(Boolean).join(" · ") || "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <Pagination
              currentPage={pagination?.page || page}
              totalPages={pagination?.totalPage || 1}
              totalItems={pagination?.total || 0}
              itemsPerPage={pagination?.limit || limit}
              itemsPerPageOptions={[10, 20, 50, 100]}
              onPageChange={(next) => updateFilters({ page: next })}
              onItemsPerPageChange={(next) => updateFilters({ limit: next, page: 1 })}
            />
          </>
        )}
      </Card>
    </div>
  );
};

export default RecentActivitiesPage;
