import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Truck, Users, BarChart3, AlertTriangle, Loader2, Car, Navigation } from "lucide-react";
import { Card, StatCard } from "@/shared/components/ui";
import { useTrips } from "@/hooks/useTrips";
import {
  useGetAllReportsQuery,
  useGetDashboardOverviewQuery,
  useGetRecentPendingBookingsQuery,
} from "@/redux/apivtwo/dashboardOnvording";
import { useGetAllActiveDriversQuery } from "@/redux/api/driversApi";
import { useGetScheduleOnboardingQuery } from "@/redux/api/bookingApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { ROUTES } from "@/constants/routes";

import { ActiveTripsTable, PendingBookingsPanel, OpenReportsPanel } from "@/features/operations";
import { TripMap } from "@/features/liveTrips";

const canViewDashboardWidgets = (role?: string | null) =>
  !role || role === "admin" || role === "dispatcher";

const Operations = ({ role }: { role?: string | null }) => {
  const navigate = useNavigate();
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  /** Trip picked on the dispatch map (driver marker click): its route is drawn. */
  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);

  const { trips, loading: tripsLoading } = useTrips();
  const { data: reportsData, isLoading: reportsLoading } = useGetAllReportsQuery({
    page: 1,
    limit: 100,
  });
  const {
    data: activeDriversRes,
    isLoading: activeDriversLoading,
    isError: activeDriversError,
    error: activeDriversErr,
    refetch: refetchActiveDrivers,
  } = useGetAllActiveDriversQuery(
    { page: currentPage, limit: itemsPerPage, sort: "-createdAt" },
    { skip: !canViewDashboardWidgets(role), refetchOnMountOrArgChange: true },
  );
  const {
    data: pendingBookingsRes,
    isLoading: pendingBookingsLoading,
    isError: pendingBookingsError,
    error: pendingBookingsErr,
    refetch: refetchPendingBookings,
  } = useGetRecentPendingBookingsQuery(undefined, {
    skip: !canViewDashboardWidgets(role),
    refetchOnMountOrArgChange: true,
  });
  const { data: overviewRes, isLoading: overviewLoading } = useGetDashboardOverviewQuery(
    undefined,
    { skip: !canViewDashboardWidgets(role) },
  );
  // QA 12/22 round 5 #9: the same "today" counts as the Scheduled page (every
  // trip whose service date is today in the business time zone). `trips` below
  // is only the Pending Review queue, so it cannot count today's trips.
  const { data: todayRes, isLoading: todayLoading } = useGetScheduleOnboardingQuery(undefined, {
    skip: !canViewDashboardWidgets(role),
    refetchOnMountOrArgChange: true,
  });
  const totalVehicles: number | undefined = overviewRes?.data?.totalVehicles;
  const reports = reportsData?.data ?? [];
  const activeDuties = activeDriversRes?.data ?? [];
  const onDutyTotal = activeDriversRes?.pagination?.total ?? 0;
  const recentPendingBookings = pendingBookingsRes?.data ?? [];

  const loading = tripsLoading || reportsLoading || activeDriversLoading;
  const showInitialLoader = loading && !(trips?.length || activeDuties.length || reports?.length);

  const selectedTrip = useMemo(
    () =>
      selectedTripId
        ? (trips || []).find((t: any) => String(t?.id ?? t?._id) === String(selectedTripId)) ?? null
        : null,
    [trips, selectedTripId],
  );

  const pendingTrips = (trips || []).filter((t: any) => t?.status === "pending_review");
  const openReports = (reports || []).filter((r) => {
    const s = String(r?.reportStatus || "").toLowerCase();
    return s === "open" || s === "pending" || s === "reviewing";
  });

  const tripsToday = todayRes?.data?.todayTotalTrips ?? 0;
  const completedToday = todayRes?.data?.todayCompletedStatusTrips ?? 0;
  const completionRate = tripsToday > 0 ? Math.round((completedToday / tripsToday) * 100) : 0;

  if (showInitialLoader) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
          <p className="text-sm text-ink-4">Loading operations…</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6   duration-500">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="type-page-title">Operations</h1>
          <p className="text-sm text-ink-3 font-medium mt-1 tracking-normal flex items-center gap-2">
            {todayLoading ? "…" : tripsToday} {tripsToday === 1 ? "trip" : "trips"} today
            {loading ? (
              <Loader2 size={14} className="animate-spin text-primary" aria-label="Refreshing" />
            ) : null}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-4">
        <button
          type="button"
          onClick={() => navigate(ROUTES.fleet)}
          className="text-left cursor-pointer transition-transform hover:scale-[1.02] active:scale-95"
          title="Open fleet"
        >
          <StatCard
            label="Total Fleet Vehicles"
            value={overviewLoading ? "…" : (totalVehicles ?? 0)}
            sub={`${onDutyTotal} drivers on duty`}
            icon={Car}
            accent="primary"
          />
        </button>
        <StatCard
          label="Trips Today"
          value={todayLoading ? "…" : tripsToday}
          sub={`${pendingTrips.length} pending review`}
          icon={Truck}
          accent="primary"
        />
        <StatCard
          label="On Duty Now"
          value={onDutyTotal}
          sub="Active fleet"
          icon={Users}
          accent="accent"
        />
        <StatCard
          label="Completed Today"
          value={`${completionRate}%`}
          sub={`${completedToday} of ${tripsToday || "—"} trips`}
          icon={BarChart3}
          accent="accent"
        />
        <StatCard
          label="Action Required"
          value={pendingTrips.length + openReports.length}
          sub="Needs attention"
          icon={AlertTriangle}
          accent="warning"
        />
      </div>

      {/* Dispatch map (QA-15 TripMap, same as Live Trips): every working driver at
          their last position; click a driver for their address and trip route. */}
      {canViewDashboardWidgets(role) && (
        <Card className="overflow-hidden p-0">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line-2">
            <div className="flex items-center gap-2">
              <Navigation size={14} className="text-primary" />
              <h3 className="text-sm font-semibold text-ink">Dispatch Map</h3>
            </div>
            <button
              type="button"
              onClick={() => navigate(ROUTES.live)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              Open Live Trips
            </button>
          </div>
          <div className="p-3">
            <TripMap
              drivers={[]}
              trips={trips}
              selectedDriver={null}
              selectedTrip={selectedTrip}
              setSelectedTripId={setSelectedTripId}
              className="h-[380px]"
            />
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <ActiveTripsTable
            duties={activeDuties}
            pagination={activeDriversRes?.pagination}
            currentPage={currentPage}
            itemsPerPage={itemsPerPage}
            isLoading={activeDriversLoading}
            isError={activeDriversError}
            errorMessage={apiErrorMessage(activeDriversErr, "Failed to load on-duty drivers")}
            onRetry={refetchActiveDrivers}
            onPageChange={setCurrentPage}
            onItemsPerPageChange={(size) => {
              setItemsPerPage(size);
              setCurrentPage(1);
            }}
          />
        </div>

        <div className="space-y-4">
          <PendingBookingsPanel
            bookings={recentPendingBookings}
            isLoading={pendingBookingsLoading}
            isError={pendingBookingsError}
            errorMessage={apiErrorMessage(pendingBookingsErr, "Failed to load pending bookings")}
            onRetry={refetchPendingBookings}
            onReviewClick={() => navigate(`${ROUTES.bookings}?tab=pending`)}
            onRowClick={() => navigate(`${ROUTES.bookings}?tab=pending`)}
          />
          <OpenReportsPanel openReports={openReports} onReviewClick={() => navigate("/reports")} />
        </div>
      </div>
    </div>
  );
};

export default Operations;
