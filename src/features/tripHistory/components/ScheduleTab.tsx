import React, { useState, useMemo, useRef, useLayoutEffect } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Truck,
  Clock,
  MapPin,
  Users,
  Calendar,
  AlertTriangle,
  UserPlus,
  Activity,
  CheckCircle2,
  CircleDot,
  Layers,
  Loader2,
  List,
  Map as MapIcon,
  XCircle,
} from "lucide-react";
import { Card, Avatar, Badge, TripStatusBadge, UsDateInput } from "@/shared/components/ui";
import { tripStatusStyle, tripStatusSwatch } from "@/shared/components/ui/tripStatusConfig";
import { formatWallClock, formatUsDate, formatTripId } from "@/utils/helpers";
import {
  assignFilterToUnassignQuery,
  type DriverAssignmentFilter,
} from "@/features/bookings/utils/helpers";
import { DriverDayPanel } from "./DriverDayPanel";
import ScheduleAgenda from "./ScheduleAgenda";
import { ScheduleDriverSelect } from "./ScheduleDriverSelect";
import { TripHistoryMap } from "./TripHistoryMap";
import { DriverAssignSelect } from "@/features/bookings/components/DriverAssignSelect";
import { ListLoadError } from "@/shared/components/ui/ListLoadError";
import type { TripHistoryDriver, TripHistoryRecord, TripUpdateHandler } from "../types";
import {
  businessTodayDate,
  estimateTripDurationMinutes,
  formatLocalDateKey,
  isBusinessToday,
  parseClockTimeToMinutes,
} from "../utils/dateTime";
import { businessNow } from "@/features/bookings/utils/businessTime";
import {
  findScheduleConflicts,
  canAssignInSchedule,
  countLabel,
  isUnassignedWork,
  routeStopText,
  scheduleBuckets,
  scheduleTotalTrips,
} from "../utils/schedule";

interface ScheduleTabProps {
  drivers: TripHistoryDriver[];
  trips: TripHistoryRecord[];
  /** Open the shared trip detail / assignment drawer (reuses the existing flow). */
  onTripClick?: (id: string) => void;
  /** Persist reassign/unassign from the run sheet (id, patch). */
  updateTrip?: TripUpdateHandler;
  onboardingData?: {
    todayTotalTrips: number;
    todayAssignedStatusTrips: number;
    todayInProgressStatusTrips: number;
    todayCompletedStatusTrips: number;
    todayCancelledStatusTrips: number;
  };
  /** Server total for the selected date's list (pagination.total). */
  listTotal?: number;
  /** The chosen period's trips are not here yet: nothing is shown for it. */
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  onFilterChange?: (params: {
    serviceDate?: string;
    bookingStatus?: string;
    unassign?: boolean;
    startDate?: string;
    endDate?: string;
  }) => void;
  /** `onDone` gets the trips that were not assigned: they stay ticked. */
  onBulkAssign?: (
    driverId: string,
    ids: string[],
    clientWarnings: string[],
    onDone: (notAssigned: string[]) => void,
  ) => void;
}

// Timeline window: 6 AM → 10 PM (covers virtually all NEMT operating hours).
const START_HOUR = 6;
const END_HOUR = 22;
const TOTAL_HOURS = END_HOUR - START_HOUR;
const TOTAL_MIN = TOTAL_HOURS * 60;

const IN_PROGRESS = ["dispatched", "en_route", "arrived", "in_trip", "in-progress", "trip-started"];

// Estimated trip length in minutes (duration string → miles → sensible default).
const getTripMinutes = (trip: any): number => {
  const pTime = trip.requestedPickup || trip.pickupTime;
  if (pTime) {
    const parsed = parseClockTimeToMinutes(pTime);
    if (parsed != null) return Math.max(0, parsed - START_HOUR * 60);
  }
  if (trip.scheduledTime) {
    // scheduledTime is built from serviceDate + pickup on the browser's clock
    // (combineServiceDateTime), so read it back on that clock. Its "T07:00Z"
    // text is UTC and put trips at the wrong hour outside UTC.
    const d = new Date(trip.scheduledTime);
    if (!isNaN(d.getTime())) {
      return Math.max(0, (d.getHours() - START_HOUR) * 60 + d.getMinutes());
    }
  }
  return (8 - START_HOUR) * 60;
};

/** "Now" on the timeline, on the business wall clock (not the browser's). */
const businessMinutesNow = () => businessNow().minutes - START_HOUR * 60;

const pctFromMinutes = (mins: number) => {
  const clamped = Math.max(0, Math.min(TOTAL_MIN, mins));
  return (clamped / TOTAL_MIN) * 100;
};

// Status colours come from the badge map (QA 12/22 round 5 #14).
const statusAccent = (status: string) => tripStatusSwatch(status);

/** Legend entries: statuses the server stores, in trip order. */
const LEGEND_STATUSES = [
  "pending_review",
  "confirmed",
  "assigned",
  "in-progress",
  "completed",
  "cancelled",
  "no-show",
];

export const ScheduleTab: React.FC<ScheduleTabProps> = ({
  drivers,
  trips,
  onTripClick,
  updateTrip,
  onboardingData,
  listTotal,
  isLoading,
  isError,
  onRetry,
  onFilterChange,
  onBulkAssign,
}) => {
  const [selectedDate, setSelectedDate] = useState<Date>(() => businessTodayDate());
  const [statusFilter, setStatusFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState<DriverAssignmentFilter>("");
  const [dayDriverId, setDayDriverId] = useState<string | null>(null);
  /** Today and the six days after it, as one list. */
  const [weekView, setWeekView] = useState(false);
  const [showMap, setShowMap] = useState(false);
  const [mapTripId, setMapTripId] = useState<string | null>(null);
  const [pickedIds, setPickedIds] = useState<string[]>([]);
  const [scheduleView, setScheduleView] = useState<"agenda" | "timeline">("agenda");
  const initialized = useRef(false);

  // Before the paint, so a new date never appears above the old date's trips.
  useLayoutEffect(() => {
    const serviceDate = formatLocalDateKey(selectedDate);
    const bookingStatus = statusFilter !== "all" ? statusFilter : undefined;
    const unassign = assignFilterToUnassignQuery(assignFilter);
    const weekEnd = businessTodayDate();
    weekEnd.setDate(weekEnd.getDate() + 6);
    onFilterChange?.({
      ...(weekView
        ? {
            startDate: formatLocalDateKey(businessTodayDate()),
            endDate: formatLocalDateKey(weekEnd),
          }
        : { serviceDate }),
      bookingStatus,
      ...(unassign !== undefined ? { unassign } : {}),
    });
  }, [selectedDate, weekView, statusFilter, assignFilter, onFilterChange]);

  const isToday = !weekView && isBusinessToday(selectedDate);
  const tomorrow = businessTodayDate();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const isTomorrow = !weekView && formatLocalDateKey(selectedDate) === formatLocalDateKey(tomorrow);
  const pickDay = (day: Date) => {
    setWeekView(false);
    setSelectedDate(day);
  };
  // A timeline is one day; seven days are shown as the list.
  const view = weekView ? "agenda" : scheduleView;
  const periodText = weekView ? "the next 7 days" : formatUsDate(selectedDate);

  // Trips supplied directly from backend (backend handles serviceDate and bookingStatus filtering).
  const dayTrips = useMemo(() => trips || [], [trips]);

  const driverById = useMemo(() => {
    const m: Record<string, any> = {};
    (drivers || []).forEach((d) => {
      m[String(d.id)] = d;
    });
    return m;
  }, [drivers]);

  // Trips that still need a driver (cancelled / declined / no-show / completed
  // are not work to do: QA 12/22 round 5 #5).
  const unassignedTrips = useMemo(() => dayTrips.filter(isUnassignedWork), [dayTrips]);

  // Only trips still in the list and still assignable stay picked.
  const pickedTrips = useMemo(
    () => dayTrips.filter((t: any) => pickedIds.includes(t.id) && canAssignInSchedule(t)),
    [dayTrips, pickedIds],
  );
  const togglePicked = (id: string) =>
    setPickedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Same driver or vehicle on overlapping open trips (QA 12/22 round 5 #6).
  const conflictIds = useMemo(
    () => findScheduleConflicts(dayTrips, estimateTripDurationMinutes),
    [dayTrips],
  );

  // Per-driver sorted trips.
  const tripsByDriver = useMemo(() => {
    const byDriver: Record<string, any[]> = {
      __UNASSIGNED__: unassignedTrips,
    };
    (drivers || []).forEach((d) => {
      byDriver[String(d.id)] = [];
    });

    dayTrips.forEach((t: any) => {
      if (t.driverId && String(t.driverId) !== "null") {
        const dId = String(t.driverId);
        if (!byDriver[dId]) byDriver[dId] = [];
        byDriver[dId].push(t);
      }
    });

    Object.values(byDriver).forEach((list) => {
      list.sort(
        (a, b) => new Date(a.scheduledTime).getTime() - new Date(b.scheduledTime).getTime(),
      );
    });
    return byDriver;
  }, [dayTrips, drivers, unassignedTrips]);

  // KPI metrics for the day.
  const kpis = useMemo(() => {
    // The today total has no filter in it: used only when none is set.
    const wholeToday = isToday && statusFilter === "all" && !assignFilter;
    return {
      total: scheduleTotalTrips(wholeToday, onboardingData, listTotal, dayTrips.length),
      ...scheduleBuckets(dayTrips),
      conflicts: conflictIds.size,
    };
  }, [dayTrips, conflictIds, isToday, statusFilter, assignFilter, onboardingData, listTotal]);

  // Drivers shown on the board.
  const visibleDrivers = useMemo(() => {
    const knownIds = new Set((drivers || []).map((d) => String(d.id)));
    let list: any[] = [...(drivers || [])];

    // Include dynamically synthesized drivers for trips that have a driverId not in the drivers list
    Object.keys(tripsByDriver).forEach((dId) => {
      if (dId !== "__UNASSIGNED__" && !knownIds.has(dId) && tripsByDriver[dId].length > 0) {
        const sampleTrip = tripsByDriver[dId][0];
        const synthName = sampleTrip.driverName || "Assigned Driver";
        list.push({
          id: dId,
          _id: dId,
          name: synthName,
          initials: `${synthName[0] || "D"}`,
          onDuty: true,
          status: "available",
        });
      }
    });

    list = list.filter((d) => d.onDuty || (tripsByDriver[String(d.id)] || []).length > 0);

    if (unassignedTrips.length > 0) {
      list = [
        {
          id: "__UNASSIGNED__",
          name: "Unassigned Trips",
          initials: "UT",
          onDuty: true,
          isVirtualUnassigned: true,
          vehicle: { plate: "Pending Assign", type: "Queue" },
        },
        ...list,
      ];
    }
    return list;
  }, [drivers, tripsByDriver, unassignedTrips]);

  // The "Unassigned Trips" row is not a driver: it has no run sheet.
  const dayDriver = visibleDrivers.find(
    (d) => String(d.id) === String(dayDriverId) && !d.isVirtualUnassigned,
  );

  const timelineHours = Array.from({ length: TOTAL_HOURS + 1 }, (_, i) => START_HOUR + i);
  const nowPct = pctFromMinutes(businessMinutesNow());

  const shiftDay = (delta: number) => {
    initialized.current = true;
    const d = new Date(selectedDate);
    d.setDate(d.getDate() + delta);
    pickDay(d);
  };

  const STATUS_OPTIONS = [
    { value: "all", label: "All statuses" },
    { value: "pending", label: "Pending" },
    { value: "assigned", label: "Assigned" },
    { value: "in-progress", label: "In Progress" },
    { value: "confirmed", label: "Confirmed" },
    { value: "trip-completed", label: "Completed" },
    { value: "cancelled", label: "Cancelled" },
  ];

  return (
    <div className="space-y-5   duration-500 pb-16">
      {/* ───────── Toolbar ───────── */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3 bg-white p-3 rounded-2xl border border-line-2 shadow-sm">
        <div className="flex items-center gap-3 flex-wrap">
          {/* Date navigator */}
          <div className="flex items-center gap-1.5 p-1 bg-bg rounded-xl border border-line-2">
            <button
              onClick={() => shiftDay(-1)}
              className="w-8 h-8 rounded-lg bg-white hover:bg-primary/5 flex items-center justify-center text-ink-3 hover:text-primary transition-colors border border-line-2/50 shadow-sm"
              title="Previous day"
            >
              <ChevronLeft size={16} />
            </button>
            <div className="px-3 text-xs font-semibold text-ink min-w-[150px] text-center flex items-center justify-center gap-2">
              <Calendar size={14} className="text-primary" />
              {weekView
                ? "Next 7 days"
                : `${selectedDate.toLocaleDateString("en-US", { weekday: "short" })} ${formatUsDate(selectedDate)}`}
              {isToday && (
                <span className="text-xs font-bold text-accent bg-accent/10 px-1.5 py-0.5 rounded-full">
                  TODAY
                </span>
              )}
            </div>
            <button
              onClick={() => shiftDay(1)}
              className="w-8 h-8 rounded-lg bg-white hover:bg-primary/5 flex items-center justify-center text-ink-3 hover:text-primary transition-colors border border-line-2/50 shadow-sm"
              title="Next day"
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div
            className="inline-flex rounded-lg border border-line-2 bg-bg p-1"
            role="group"
            aria-label="Days shown"
          >
            {[
              { label: "Today", active: isToday, pick: () => pickDay(businessTodayDate()) },
              { label: "Tomorrow", active: isTomorrow, pick: () => pickDay(tomorrow) },
              { label: "Next 7 days", active: weekView, pick: () => setWeekView(true) },
            ].map((d) => (
              <button
                key={d.label}
                type="button"
                aria-pressed={d.active}
                onClick={() => {
                  initialized.current = true;
                  d.pick();
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${d.active ? "bg-white text-primary shadow-sm" : "text-ink-4 hover:text-ink"}`}
              >
                {d.label}
              </button>
            ))}
          </div>

          <UsDateInput
            value={formatLocalDateKey(selectedDate)}
            onChange={(v) => {
              if (v) {
                const [y, m, d] = v.split("-").map(Number);
                initialized.current = true;
                pickDay(new Date(y, m - 1, d));
              }
            }}
            className="bg-white border border-line-2 hover:border-primary/40 rounded-xl py-2 px-3 text-xs font-medium text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none h-9 cursor-pointer transition-colors"
            aria-label="Jump to date"
          />

          {isLoading && (
            <div className="flex items-center gap-1.5 px-2.5 py-1.5 bg-primary/10 text-primary text-xs font-semibold rounded-xl">
              <Loader2 size={13} className="animate-spin text-primary" />
              <span>Loading trips…</span>
            </div>
          )}
        </div>

        <select
          value={assignFilter}
          onChange={(e) => setAssignFilter(e.target.value as DriverAssignmentFilter)}
          className="bg-white border border-line rounded-xl py-2 pl-3 pr-8 text-xs font-medium text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none h-9 cursor-pointer appearance-none transition-colors"
          title="Filter by driver assignment"
        >
          <option value="">All assignments</option>
          <option value="unassigned">Unassigned only</option>
          <option value="assigned">Assigned only</option>
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="bg-white border border-line rounded-xl py-2 pl-3 pr-8 text-xs font-medium text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none h-9 cursor-pointer appearance-none transition-colors"
        >
          {STATUS_OPTIONS.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </div>

      {isError && <ListLoadError onRetry={() => onRetry?.()} />}
      {isError && dayTrips.length === 0 ? null : isLoading ? (
        <Card
          className="flex items-center justify-center gap-2 py-20 text-sm text-ink-4"
          role="status"
        >
          <Loader2 size={18} className="animate-spin text-primary" /> {`Loading trips for ${periodText}…`}
        </Card>
      ) : (
        <>
          {/* ───────── KPI strip ───────── */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {[
              {
                label: "Total Trips",
                value: kpis.total,
                icon: Layers,
                tone: "text-ink",
                bg: "bg-ink/5",
                ic: "text-ink-3",
              },
              {
                label: "Assigned",
                value: kpis.assigned,
                icon: CheckCircle2,
                tone: "text-ink",
                bg: "bg-accent/10",
                ic: "text-accent",
              },
              {
                label: "Unassigned",
                value: kpis.unassigned,
                icon: UserPlus,
                tone: "text-ink",
                bg: "bg-warning/10",
                ic: "text-warning-dark",
              },
              {
                label: "In Progress",
                value: kpis.inProgress,
                icon: Activity,
                tone: "text-ink",
                bg: "bg-primary/10",
                ic: "text-primary",
              },
              {
                label: "Completed",
                value: kpis.completed,
                icon: CircleDot,
                tone: "text-ink",
                bg: "bg-accent/10",
                ic: "text-accent",
              },
              {
                label: "Cancelled",
                value: kpis.closed,
                icon: XCircle,
                tone: "text-ink",
                bg: "bg-ink/5",
                ic: "text-ink-3",
              },
              {
                label: "Overlapping",
                value: kpis.conflicts,
                icon: AlertTriangle,
                tone: kpis.conflicts ? "text-urgent" : "text-ink",
                bg: "bg-urgent/10",
                ic: "text-urgent",
              },
            ].map((k) => (
              <div
                key={k.label}
                className="flex items-center gap-3 px-3.5 py-3 bg-white rounded-2xl border border-line-2 shadow-sm"
              >
                <div
                  className={`w-9 h-9 rounded-xl ${k.bg} flex items-center justify-center shrink-0`}
                >
                  <k.icon size={16} className={k.ic} />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-ink-4 uppercase tracking-wide truncate">
                    {k.label}
                  </p>
                  <p className={`text-xl font-bold leading-none ${k.tone}`}>{k.value}</p>
                </div>
              </div>
            ))}
          </div>

          <p className="px-1 text-xs text-ink-4">
            Each trip is in one box: Unassigned includes trips in Pending Review, Cancelled includes
            declined trips and no-shows.
            {kpis.total > dayTrips.length && dayTrips.length > 0
              ? ` The boxes and the list cover the first ${dayTrips.length} of ${kpis.total} trips; narrow the filters to see the rest.`
              : ""}
          </p>

          {/* ───────── Unassigned Trips Banner ───────── */}
          {unassignedTrips.length > 0 && (
            <div className="flex flex-col gap-3 p-4 rounded-2xl border border-warning/40 bg-amber-50/50 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <UserPlus size={18} className="text-warning-dark shrink-0" />
                  <p className="text-sm font-bold text-ink">
                    {unassignedTrips.length} Unassigned{" "}
                    {unassignedTrips.length === 1 ? "Trip" : "Trips"} for {periodText}
                  </p>
                </div>
                <span className="text-xs text-ink-4">Best matching driver is listed first</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {unassignedTrips.map((trip: any) => (
                  <div
                    key={trip.id}
                    className="p-3 bg-white rounded-xl border border-line-2 shadow-sm flex flex-col justify-between gap-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-xs font-bold text-primary">
                          {formatTripId(trip.id)}
                        </span>
                        <p className="text-sm font-semibold text-ink">
                          {trip.rider?.name || "Rider"}
                        </p>
                        <p className="text-xs text-ink-4">
                          {trip.reason || trip.tripReason || "Medical"} ·{" "}
                          {trip.type === "round-trip" || trip.type === "round_trip"
                            ? "Round Trip"
                            : "One Way"}
                        </p>
                      </div>
                      {/* QA round 6 #15: same colour as the agenda and the legend. */}
                      <TripStatusBadge
                        status={String(trip.status || "pending")}
                        className="text-xs"
                      />
                    </div>
                    <div className="flex items-center gap-2 text-xs text-ink-3 bg-bg px-2.5 py-1 rounded-lg flex-wrap">
                      <Clock size={12} className="text-primary shrink-0" />
                      <span>
                        {weekView ? `${formatUsDate(trip.serviceDate)} · ` : ""}Pickup{" "}
                        {trip.requestedPickup || formatWallClock(trip.scheduledTime)}
                      </span>
                      {/* A return leg has no appointment (the stored value is its pickup). */}
                      {trip.appointmentTime && trip.legRole !== "return" && (
                        <span className="text-ink-4">· Appt {trip.appointmentTime}</span>
                      )}
                      {trip.returnTime && (
                        <span className="text-primary font-semibold">
                          · Return {trip.returnTime}
                        </span>
                      )}
                    </div>
                    {updateTrip && (
                      <ScheduleDriverSelect
                        trip={trip}
                        drivers={drivers}
                        allTrips={dayTrips}
                        updateTrip={updateTrip}
                      />
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ───────── Density-friendly schedule view switcher ───────── */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-line-2 bg-white px-4 py-3">
            <div>
              <p className="text-sm font-semibold text-ink">Daily schedule</p>
              <p className="mt-0.5 text-xs text-ink-4">
                Agenda keeps high-volume hours readable; Timeline shows driver utilization.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMap((v) => !v)}
                aria-pressed={showMap}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${showMap ? "border-primary bg-primary text-white" : "border-line-2 bg-white text-ink-3 hover:text-ink"}`}
              >
                <MapIcon size={14} /> {showMap ? "Hide map" : "Show map"}
              </button>
              <div
                className="inline-flex rounded-lg border border-line-2 bg-bg p-1"
                role="group"
                aria-label="Schedule view"
              >
                <button
                  type="button"
                  onClick={() => setScheduleView("agenda")}
                  aria-pressed={view === "agenda"}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${view === "agenda" ? "bg-white text-primary shadow-sm" : "text-ink-4 hover:text-ink"}`}
                >
                  <List size={14} /> Agenda
                </button>
                <button
                  type="button"
                  disabled={weekView}
                  title={weekView ? "The timeline shows one day" : undefined}
                  onClick={() => setScheduleView("timeline")}
                  aria-pressed={view === "timeline"}
                  className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${view === "timeline" ? "bg-white text-primary shadow-sm" : "text-ink-4 hover:text-ink"}`}
                >
                  <Clock size={14} /> Timeline
                </button>
              </div>
            </div>
          </div>

          {/* ───────── Conflict banner (only when action is needed) ───────── */}
          {kpis.conflicts > 0 && (
            <div className="flex flex-wrap items-center gap-3 px-4 py-3 rounded-2xl border border-urgent/20 bg-urgent-light/30">
              <AlertTriangle size={16} className="text-urgent shrink-0" />
              <p className="text-xs font-medium text-ink">
                <span className="font-bold text-urgent">{countLabel(kpis.conflicts, "trip")}</span>{" "}
                overlap with another trip of the same driver or vehicle
              </p>
            </div>
          )}

          {onBulkAssign && pickedTrips.length > 0 && (
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-primary/20 bg-primary-tint/40 px-4 py-2.5">
              <span className="text-xs font-semibold text-primary-dark">
                {countLabel(pickedTrips.length, "trip")} selected
              </span>
              <div className="w-56">
                <DriverAssignSelect
                  drivers={drivers}
                  allTrips={dayTrips}
                  allowUnassign={false}
                  placeholder="Assign a driver…"
                  onAssign={(driverId, clientWarnings) => {
                    if (!driverId) return;
                    onBulkAssign(
                      driverId,
                      pickedTrips.map((t: any) => t.id),
                      clientWarnings,
                      setPickedIds,
                    );
                  }}
                  className="w-full rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-medium text-ink outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setPickedIds([])}
                className="text-xs font-semibold text-ink-4 hover:text-ink"
              >
                Clear
              </button>
            </div>
          )}

          <div className="flex flex-col items-start gap-5 xl:flex-row">
            <div className="w-full min-w-0 flex-1">
              {view === "agenda" && dayTrips.length > 0 ? (
                <ScheduleAgenda
                  trips={dayTrips}
                  drivers={drivers}
                  conflictIds={conflictIds}
                  onTripClick={onTripClick}
                  updateTrip={updateTrip}
                  selectedIds={pickedIds}
                  onToggleSelect={onBulkAssign ? togglePicked : undefined}
                  mapTripId={showMap ? mapTripId : null}
                  stacked={showMap}
                  onShowOnMap={(id) => {
                    setMapTripId(id);
                    setShowMap(true);
                  }}
                />
              ) : null}

              {/* ───────── Driver timeline (Gantt) ───────── */}
              <Card
                className={`${view === "timeline" ? "" : "hidden"} overflow-x-auto relative p-0`}
              >
                <div className="min-w-[1100px]">
                  {/* Header / hour ruler */}
                  <div className="sticky top-0 z-30 flex bg-bg border-b border-line-2">
                    <div className="w-[260px] min-w-[260px] shrink-0 p-4 border-r border-line-2 flex items-center justify-between">
                      <span className="text-xs font-bold text-ink-3 uppercase tracking-wide">
                        Driver & Fleet
                      </span>
                      <span className="text-xs text-ink-4">{visibleDrivers.length}</span>
                    </div>
                    <div className="flex-1 relative h-14">
                      {timelineHours.map((hour, idx) => {
                        const left = (idx / TOTAL_HOURS) * 100;
                        const display = hour > 12 ? hour - 12 : hour;
                        const ampm = hour >= 12 ? "PM" : "AM";
                        return (
                          <div
                            key={hour}
                            className="absolute top-0 bottom-0 border-l border-line-2/40"
                            style={{ left: `${left}%` }}
                          >
                            <span className="absolute -left-5 top-4 w-10 text-center text-xs font-bold text-ink-3">
                              {display}
                              <span className="text-xs text-ink-4 ml-0.5">{ampm}</span>
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Rows */}
                  <div className="divide-y divide-line-2/40 relative bg-bg/20">
                    {visibleDrivers.map((driver) => {
                      const driverTrips = tripsByDriver[String(driver.id)] || [];
                      const shownTrips = driverTrips;
                      const totalMiles = driverTrips.reduce(
                        (s: number, t: any) => s + (Number(t.miles) || 0),
                        0,
                      );
                      const hasConflict = driverTrips.some((t: any) => conflictIds.has(t.id));

                      return (
                        <div
                          key={driver.id}
                          className="flex min-h-[88px] group hover:bg-white/60 transition-colors relative z-10"
                        >
                          {/* Driver sidebar — click to open the driver's run sheet */}
                          <button
                            type="button"
                            onClick={() => setDayDriverId(driver.id)}
                            title="View this driver's day"
                            className="w-[260px] min-w-[260px] shrink-0 p-3 border-r border-line-2/40 bg-bg/20 hover:bg-primary-tint/20 transition-colors flex flex-col justify-center gap-2 text-left cursor-pointer"
                          >
                            <div className="flex items-center gap-2.5">
                              <Avatar initials={driver.initials} size="sm" online={driver.onDuty} />
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-1.5">
                                  <p className="text-sm font-semibold text-ink truncate">
                                    {driver.name}
                                  </p>
                                  {hasConflict && (
                                    <AlertTriangle size={11} className="text-urgent shrink-0" />
                                  )}
                                </div>
                                <div className="flex items-center gap-1 mt-0.5">
                                  <Truck size={10} className="text-ink-4 shrink-0" />
                                  <span className="text-xs text-ink-4 truncate">
                                    {[driver.vehicle?.plate, driver.vehicle?.type]
                                      .filter(Boolean)
                                      .join(" · ") || "No vehicle"}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 pl-10">
                              {driverTrips.length > 0 ? (
                                <>
                                  <Badge variant="primary" className="text-xs py-0">
                                    {driverTrips.length}{" "}
                                    {driverTrips.length === 1 ? "trip" : "trips"}
                                  </Badge>
                                  {totalMiles > 0 && (
                                    <span className="text-xs font-medium text-ink-4">
                                      {totalMiles.toFixed(1)} mi
                                    </span>
                                  )}
                                </>
                              ) : (
                                <span className="text-xs font-medium text-ink-4">
                                  {driver.onDuty ? "On duty · idle" : "Off duty"}
                                </span>
                              )}
                            </div>
                          </button>

                          {/* Timeline lane */}
                          <div className="flex-1 relative p-2 overflow-hidden bg-white">
                            {timelineHours.map((_, idx) => (
                              <div
                                key={`bg-${idx}`}
                                className="absolute top-0 bottom-0 border-l border-line-2/20"
                                style={{ left: `${(idx / TOTAL_HOURS) * 100}%` }}
                              />
                            ))}

                            {shownTrips.map((trip: any, idx: number) => {
                              const startMin = getTripMinutes(trip);
                              const startPct = pctFromMinutes(startMin);
                              const endPct = pctFromMinutes(
                                startMin + estimateTripDurationMinutes(trip),
                              );
                              const width = Math.max(endPct - startPct, 12);
                              const conflict = conflictIds.has(trip.id);
                              const inProgress = IN_PROGRESS.includes(trip.status);
                              const isLast = idx === shownTrips.length - 1;

                              // Pull-out marker on the first trip of the day.
                              const pullOut =
                                idx === 0 && startPct > 1 ? (
                                  <div
                                    className="absolute top-1/2 -translate-y-1/2 -translate-x-[calc(100%+6px)] flex items-center gap-1 z-10"
                                    style={{ left: `${startPct}%` }}
                                  >
                                    <span className="text-xs font-black text-primary/70 uppercase tracking-wide bg-primary/5 px-2 py-0.5 rounded-full border border-primary/20 whitespace-nowrap shadow-sm">
                                      PULL-OUT
                                    </span>
                                  </div>
                                ) : null;

                              // Standby connecting line between previous trip and this trip
                              let gap = null;
                              if (idx > 0) {
                                const prev = shownTrips[idx - 1];
                                const prevStartMin = getTripMinutes(prev);
                                const prevEndPct = pctFromMinutes(
                                  prevStartMin + estimateTripDurationMinutes(prev),
                                );
                                const gapW = startPct - prevEndPct;
                                if (gapW > 0.5 && !conflict) {
                                  gap = (
                                    <div
                                      className="absolute top-1/2 -translate-y-1/2 h-0.5 bg-line-2 border-t border-line-2 z-10"
                                      style={{ left: `${prevEndPct}%`, width: `${gapW}%` }}
                                      title="Standby / Driving"
                                    />
                                  );
                                }
                              }

                              // Pull-in marker after the last trip of the day.
                              const pullIn =
                                isLast && endPct < 99 ? (
                                  <div
                                    className="absolute top-1/2 -translate-y-1/2 translate-x-2 flex items-center gap-1 z-10"
                                    style={{ left: `${endPct}%` }}
                                  >
                                    <span className="text-xs font-black text-ink-4 uppercase tracking-wide bg-ink/5 px-2 py-0.5 rounded-full border border-line-2 whitespace-nowrap shadow-sm">
                                      PULL-IN
                                    </span>
                                  </div>
                                ) : null;

                              const displayTime =
                                trip.requestedPickup ||
                                trip.pickupTime ||
                                formatWallClock(trip.scheduledTime);

                              return (
                                <React.Fragment key={trip.id}>
                                  {pullOut}
                                  {gap}
                                  {pullIn}
                                  <button
                                    onClick={() => onTripClick?.(trip.id)}
                                    title={`${formatTripId(trip.id)} · ${trip.rider?.name || ""}\nTime: ${displayTime}\nType: ${trip.type === "round_trip" || trip.type === "round-trip" ? "Round Trip" : "One Way"}\nPickup: ${routeStopText(trip, "pickup") || "—"}\nDrop-off: ${routeStopText(trip, "dropoff") || "—"}\nStatus: ${String(trip.status).replace(/_/g, " ")}${conflict ? " · ⚠ TIME CONFLICT" : ""}`}
                                    className={`absolute top-1 bottom-1 min-w-[130px] rounded-xl shadow-sm border bg-white transition-colors cursor-pointer flex flex-col overflow-visible group/trip z-20 hover:z-40 hover:-translate-y-0.5 text-left ${conflict ? "border-urgent ring-1 ring-urgent/30 hover:ring-urgent/50 hover:shadow-lg" : "border-line-2 hover:border-primary/50 hover:shadow-lg"}`}
                                    style={{ left: `${startPct}%`, width: `${width}%` }}
                                  >
                                    <div
                                      className={`absolute left-0 top-0 bottom-0 w-1 rounded-l-xl ${statusAccent(trip.status)}`}
                                    />
                                    <div className="flex-1 p-2 pl-3 flex flex-col justify-between overflow-hidden">
                                      <div className="flex items-center justify-between gap-1 mb-0.5">
                                        <span className="text-xs font-bold text-primary truncate">
                                          {formatTripId(trip.id)}
                                        </span>
                                        {conflict ? (
                                          <AlertTriangle
                                            size={11}
                                            className="text-urgent shrink-0"
                                          />
                                        ) : inProgress ? (
                                          <span className="flex h-2 w-2 relative shrink-0">
                                            <span
                                              className={`relative inline-flex rounded-full h-2 w-2 ${statusAccent(trip.status)}`}
                                            />
                                          </span>
                                        ) : null}
                                      </div>
                                      <p className="text-xs font-bold text-ink truncate">
                                        {trip.rider?.name || "Rider"}
                                      </p>
                                      <div className="flex items-center gap-1 mt-1 bg-bg/80 px-1.5 py-0.5 rounded-md w-fit border border-line-2/50">
                                        <Clock size={10} className="text-ink-4 shrink-0" />
                                        <span className="text-xs font-semibold text-ink-3">
                                          {displayTime}
                                        </span>
                                      </div>
                                    </div>
                                  </button>
                                </React.Fragment>
                              );
                            })}

                            {driverTrips.length === 0 && (
                              <div className="absolute inset-0 flex items-center pl-3">
                                <span className="text-xs text-ink-4/70 italic">
                                  No trips scheduled
                                </span>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}

                    {/* Empty states */}
                    {visibleDrivers.length === 0 && (
                      <div className="py-16 flex flex-col items-center justify-center text-center">
                        <div className="w-12 h-12 rounded-2xl bg-white shadow-sm border border-line-2 flex items-center justify-center mb-3">
                          <Users size={20} className="text-ink-4" />
                        </div>
                        <p className="text-sm font-semibold text-ink">No drivers</p>
                        <p className="text-xs text-ink-4 mt-0.5 max-w-xs">
                          No drivers are on duty for this date.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </Card>
            </div>
            {showMap && (
              <TripHistoryMap
                trips={dayTrips}
                drivers={drivers}
                selectedId={mapTripId}
                onSelect={setMapTripId}
                onOpenDetails={onTripClick}
                onClose={() => setShowMap(false)}
                plotAll
                title="Dispatch map"
              />
            )}
          </div>

          {/* Day-level empty state */}
          {dayTrips.length === 0 && (
            <Card className="py-16 flex flex-col items-center justify-center text-center">
              <div className="w-14 h-14 rounded-2xl bg-bg border border-line-2 flex items-center justify-center mb-4">
                <Calendar size={24} className="text-ink-4" />
              </div>
              <p className="text-sm font-semibold text-ink">No trips scheduled for {periodText}</p>
              <p className="text-xs text-ink-4 mt-1 max-w-sm">
                Pick another date, or create a booking to start building this day's schedule.
              </p>
            </Card>
          )}
        </>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 px-1">
        {LEGEND_STATUSES.map((status) => (
          <div key={status} className="flex items-center gap-1.5">
            <span className={`w-2.5 h-2.5 rounded-sm ${statusAccent(status)}`} />
            <span className="text-xs text-ink-4">{tripStatusStyle(status).label}</span>
          </div>
        ))}
        <div className="flex items-center gap-1.5">
          <AlertTriangle size={11} className="text-urgent" />
          <span className="text-xs text-ink-4">Overlapping trips</span>
        </div>
        <span className="text-xs text-ink-4 ml-auto hidden sm:inline">
          Tip: click a driver to open their full day run sheet
        </span>
      </div>

      {/* Dedicated single-driver day run sheet */}
      {dayDriver && (
        <DriverDayPanel
          driver={dayDriver}
          trips={trips}
          date={selectedDate}
          onClose={() => setDayDriverId(null)}
          onTripClick={onTripClick}
          drivers={drivers}
          updateTrip={updateTrip}
        />
      )}
    </div>
  );
};
