import React from "react";
import {
  Search,
  MapPin,
  ArrowRight,
  Repeat,
  MoveRight,
  Filter,
  DollarSign,
  ClipboardList,
  Download,
  X,
  Accessibility,
  Bed,
  Disc,
  Info,
  User,
  Loader2,
} from "lucide-react";
import {
  Card,
  Avatar,
  InlineTextInput,
  InlineTimeInput,
  InlineDateTimeInput,
  INLINE_EDIT_INPUT_CLASS,
  GoogleMapsRouteButton,
  Pagination,
  SearchInput,
} from "@/shared/components/ui";
import { formatShortDate, formatTripId } from "@/utils/helpers";
import { BUSINESS_TIME_LABEL } from "@/features/bookings/utils/businessTime";
import {
  isRoundTrip,
  resolveMediaUrl,
  formatPricingZone,
  type DriverAssignmentFilter,
} from "@/features/bookings/utils/helpers";
import {
  BookingZoneCell,
  BookingMilesCell,
  BookingCopayCell,
  BookingPayerChargeCell,
  BookingTotalCell,
} from "@/features/bookings/components/BookingPricingColumns";
import { RouteLocationLabel } from "@/features/bookings/components/RouteLocationLabel";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { ServiceDateFilter } from "./ServiceDateFilter";
import {
  DriverAssignSelect,
  WILL_CALL_BEFORE_DRIVER_TOOLTIP,
} from "@/features/bookings/components/DriverAssignSelect";
import type { TripHistoryDriver, TripHistoryRecord, TripUpdateHandler } from "../types";
import { closedInlineLock } from "../utils/closedTrip";

/** Closed trip: hover text of its read-only inline times, status and driver (else null). */
const inlineLockOf = (trip: TripHistoryRecord): string | null =>
  closedInlineLock(trip, formatTripId(trip.id || trip._id));

// Values are the trip's status as mapped from the server (pending shows as
// pending_review); mapPatchToApiPayload turns them back into bookingStatus.
const TRIP_STATUS_OPTIONS = [
  { value: "pending_review", label: "Pending Review" },
  { value: "confirmed", label: "Confirmed" },
  { value: "assigned", label: "Assigned" },
  { value: "in-progress", label: "En Route" },
  { value: "trip-started", label: "Picked Up" },
  { value: "trip-completed", label: "Dropped Off" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no-show", label: "No Show" },
];

const TRIP_STATUS_STYLE: Record<string, string> = {
  pending_review: "text-amber-700 bg-amber-50",
  confirmed: "text-primary bg-primary/5",
  assigned: "text-primary bg-primary/5",
  dispatched: "text-primary bg-primary/5",
  en_route: "text-amber-700 bg-amber-50",
  arrived: "text-amber-700 bg-amber-50",
  in_trip: "text-urgent bg-urgent/5",
  "in-progress": "text-amber-700 bg-amber-50",
  "trip-started": "text-urgent bg-urgent/5",
  "trip-completed": "text-accent-dark bg-accent/10",
  completed: "text-accent-dark bg-accent/10",
  cancelled: "text-ink-3 bg-bg",
  no_show: "text-urgent bg-urgent/5",
  "no-show": "text-urgent bg-urgent/5",
};

interface TripArchiveTabProps {
  trips: TripHistoryRecord[];
  drivers: TripHistoryDriver[];
  selectedIds: string[];
  setSelectedIds: React.Dispatch<React.SetStateAction<string[]>>;
  /** Open trip details for viewing or editing. */
  onOpenDetails?: (id: string) => void;
  /** Locate this trip's vehicle on the side map. */
  onRowSelect?: (id: string | null) => void;
  selectedMapId?: string | null;
  /** Search, driver, county and date are sent to `/booking/history` by the page. */
  search: string;
  setSearch: (v: string) => void;
  driverFilter: string;
  setDriverFilter: (v: string) => void;
  /** County id, or "all". */
  countyFilter: string;
  setCountyFilter: (v: string) => void;
  assignFilter: DriverAssignmentFilter;
  setAssignFilter: (v: DriverAssignmentFilter) => void;
  /** `YYYY-MM-DD`, or '' for all dates. */
  serviceDate: string;
  setServiceDate: (v: string) => void;
  isFetching?: boolean;
  /** Render Date inside the filter bar (true when the map is hidden); the page
   *  header renders them instead when the map is shown. */
  inlineDateFilter?: boolean;
  currentPage: number;
  onPageChange: (page: number) => void;
  itemsPerPage: number;
  onItemsPerPageChange: (size: number) => void;
  totalPages: number;
  totalItems: number;
  onExportSelected: () => void;
  updateTrip: TripUpdateHandler;
}

// Normalize "8:32 AM" / "13:05" → "HH:MM"; '' if unparseable.
const to24h = (val?: string): string => {
  if (!val) return "";
  const s = String(val).trim();
  if (/^\d{2}:\d{2}$/.test(s)) return s;
  const m = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return "";
  let h = parseInt(m[1], 10);
  const ap = m[3]?.toUpperCase();
  if (ap === "PM" && h !== 12) h += 12;
  if (ap === "AM" && h === 12) h = 0;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
};

// Derive demo times from the trip's scheduled time so the pickers show realistic
// values out of the box: dispatch 20m before pickup, departure at pickup, arrival 35m after.
const demoTimeFor = (trip: any, kind: "dispatch" | "departure" | "arrival"): string => {
  const base = trip?.scheduledTime ? String(trip.scheduledTime).slice(11, 16) : "";
  if (!/^\d{2}:\d{2}$/.test(base)) return "";
  const mins = parseInt(base.slice(0, 2), 10) * 60 + parseInt(base.slice(3, 5), 10);
  const offset = kind === "dispatch" ? -20 : kind === "departure" ? 0 : 35;
  const t = (((mins + offset) % 1440) + 1440) % 1440;
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

// Borderless by default for a clean, dynamic feel; a subtle background/ring appears
// on hover/focus so the value stays editable on click without a static stroke.
// "HH:MM" (24h) → "h:MM AM/PM" for readable CSV output.
const to12h = (hhmm?: string): string => {
  if (!hhmm || !/^\d{2}:\d{2}$/.test(hhmm)) return hhmm || "";
  let h = parseInt(hhmm.slice(0, 2), 10);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${hhmm.slice(3, 5)} ${ap}`;
};

// Single source of truth for the three editable times (edited value → real actual → demo),
// reused by both the table cells and the CSV export so they always match.
const resolveTripTimes = (trip: any) => ({
  dispatch: trip.dispatchTime || demoTimeFor(trip, "dispatch"),
  departure: trip.departureTime || to24h(trip.actualPickup) || demoTimeFor(trip, "departure"),
  arrival: trip.arrivalTime || to24h(trip.actualDropoff) || demoTimeFor(trip, "arrival"),
});

export const TripArchiveTab: React.FC<TripArchiveTabProps> = ({
  trips,
  drivers,
  selectedIds,
  setSelectedIds,
  onOpenDetails,
  onRowSelect,
  selectedMapId,
  search,
  setSearch,
  driverFilter,
  setDriverFilter,
  countyFilter,
  setCountyFilter,
  assignFilter,
  setAssignFilter,
  serviceDate,
  setServiceDate,
  isFetching,
  inlineDateFilter = true,
  currentPage,
  onPageChange,
  itemsPerPage,
  onItemsPerPageChange,
  totalPages,
  totalItems,
  onExportSelected,
  updateTrip,
}) => {
  const { data: countyNamesResponse } = useGetCountyNamesQuery();
  const countiesList = (countyNamesResponse?.data || []).filter((c) => c.isActive !== false);

  // Anything past the booking stage belongs here — i.e. not pending_review, OR already
  // has a driver assigned (so a driver-assigned trip always shows in Trip History).
  // Search, date, driver, county and pagination are filtered server-side.
  const filteredTrips = (trips || []).filter(
    (t: any) => t?.status !== "pending_review" || t?.driverId,
  );

  const paginatedTrips = filteredTrips;

  const toggleSelectAll = () => {
    if (selectedIds.length === paginatedTrips.length) setSelectedIds([]);
    else setSelectedIds(paginatedTrips.map((t: any) => t.id));
  };

  const toggleSelect = (id: string, e: React.SyntheticEvent) => {
    e.stopPropagation();
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]));
  };

  return (
    <>
      <Card className="overflow-hidden border-line-2 shadow-sm">
        <div className="px-5 py-3 border-b border-line-2 bg-bg/30 space-y-3">
          <div className="flex items-center gap-3 flex-wrap">
            <SearchInput
              className="w-full sm:w-56"
              placeholder="Search trips, riders..."
              paramName="searchTerm"
              defaultValue={search}
              onSearchChange={(debouncedVal) => {
                setSearch(debouncedVal);
                onPageChange(1);
              }}
            />
            {isFetching && (
              <Loader2
                className="text-primary animate-spin shrink-0"
                size={18}
                aria-label="Loading trips"
              />
            )}

            <div className="flex items-center gap-2">
              <User size={12} className="text-ink-4" />
              <span className="text-xs text-ink-4">Assigned</span>
              <select
                value={assignFilter}
                onChange={(e) => {
                  setAssignFilter(e.target.value as DriverAssignmentFilter);
                  onPageChange(1);
                }}
                className="bg-white border border-line rounded-xl py-2 pl-3 pr-8 text-xs font-medium text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none h-9 cursor-pointer appearance-none"
              >
                <option value="">All</option>
                <option value="unassigned">Unassigned</option>
                <option value="assigned">Assigned</option>
              </select>
            </div>

            {/* Funding Source Filter */}
            <div className="flex items-center gap-2">
              <MapPin size={12} className="text-ink-4" />
              <span className="text-xs text-ink-4">Funding Source</span>
              <select
                value={countyFilter}
                onChange={(e) => {
                  setCountyFilter(e.target.value);
                  onPageChange(1);
                }}
                className="bg-white border border-line rounded-xl py-2 pl-3 pr-8 text-xs font-medium text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary outline-none h-9 cursor-pointer appearance-none"
              >
                <option value="all">All Funding Sources</option>
                {countiesList.map((county) => (
                  <option key={county._id} value={county._id}>
                    {county.name || county._id}
                  </option>
                ))}
              </select>
            </div>

            {/* Date (when map hidden) */}
            {inlineDateFilter && (
              <div className="ml-auto">
                <ServiceDateFilter value={serviceDate} onChange={setServiceDate} />
              </div>
            )}
          </div>
        </div>

        {/* Bulk-action bar — appears when one or more rows are selected */}
        {selectedIds.length > 0 && (
          <div className="flex items-center gap-3 px-5 py-2.5 bg-primary-tint/40 border-b border-primary/20    duration-200">
            <span className="text-xs font-semibold text-primary-dark whitespace-nowrap">
              {selectedIds.length} selected
            </span>
            <div className="h-4 w-px bg-primary/20" />

            <button
              type="button"
              onClick={onExportSelected}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary-dark transition-colors shadow-sm"
            >
              <Download size={13} /> Export selected
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-3 hover:bg-white hover:text-ink transition-colors"
            >
              <X size={13} /> Clear
            </button>
          </div>
        )}

        <div className="overflow-auto max-h-[calc(100vh-17rem)]">
          <table className="w-full text-left border-collapse">
            <thead className="sticky top-0 z-20 bg-bg">
              <tr className="bg-bg border-b border-line-2">
                <th className="pl-6 pr-3 py-2.5 w-10">
                  <input
                    type="checkbox"
                    checked={
                      selectedIds.length === paginatedTrips.length && paginatedTrips.length > 0
                    }
                    onChange={toggleSelectAll}
                    className="w-4 h-4 rounded border-line text-primary focus:ring-primary/20 cursor-pointer"
                  />
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">Trip ID</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[90px]">Date</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[105px]">Pickup Time</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[95px]">Appt</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[200px]">
                  Driver Arrived <span className="font-normal">({BUSINESS_TIME_LABEL})</span>
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[200px]">
                  Driver Pickup <span className="font-normal">({BUSINESS_TIME_LABEL})</span>
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[200px]">
                  Driver Drop-off <span className="font-normal">({BUSINESS_TIME_LABEL})</span>
                </th>
                <th className="px-4 py-3 type-th whitespace-nowrap min-w-[200px]">Rider</th>
                <th className="px-4 py-3 type-th whitespace-nowrap min-w-[150px]">Mobility</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[70px] text-center">
                  Seats
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap text-center min-w-[135px]">
                  Status
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[160px]">Driver</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[280px]">Route</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[130px]">Map</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[150px]">Trip Reason</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">Trip Type</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">Funding Source</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">Zone</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap text-right min-w-[72px]">
                  Miles
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap text-right min-w-[100px]">
                  Passenger copay
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap text-right min-w-[100px]">
                  Payer charge
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap text-right min-w-[90px]">
                  Total
                </th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[140px]">Program</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[150px]">User Note</th>
                <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[160px]">
                  Dispatcher/Admin Note
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-2">
              {paginatedTrips.map((trip) => (
                <tr
                  key={trip.id}
                  onClick={() => onRowSelect?.(trip.id)}
                  onDoubleClick={() => onOpenDetails?.(trip.id)}
                  title={onOpenDetails ? "Double-click to view or edit trip details" : undefined}
                  className={`transition-colors group cursor-pointer ${selectedMapId === trip.id ? "bg-primary-tint/40 ring-1 ring-inset ring-primary/30" : selectedIds.includes(trip.id) ? "bg-primary-tint/10" : "hover:bg-primary-tint/20"}`}
                >
                  <td className="pl-6 pr-3 py-3 w-10" onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(trip.id)}
                      onChange={(e) => toggleSelect(trip.id, e)}
                      className="w-4 h-4 rounded border-line text-primary focus:ring-primary/20 cursor-pointer"
                    />
                  </td>
                  <td className="px-3.5 py-3 min-w-[120px]">
                    <div className="flex flex-col gap-1.5 items-start">
                      <span className="text-xs text-ink-3 whitespace-nowrap">
                        {formatTripId(trip.id || trip._id)}
                      </span>
                      {trip.isUrgent && (
                        <span className="bg-urgent text-white text-xs font-medium px-1.5 py-0.5 rounded uppercase shadow-sm shadow-urgent/30">
                          URGENT
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[90px]">
                    <span className="text-xs font-medium text-ink whitespace-nowrap">
                      {trip?.serviceDate
                        ? formatShortDate(trip.serviceDate)
                        : trip?.scheduledTime
                          ? formatShortDate(trip.scheduledTime)
                          : "-"}
                    </span>
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[105px]">
                    <InlineTimeInput
                      value={trip?.pickupTime || trip?.requestedPickup}
                      ariaLabel={`Pickup time for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onCommit={(pickupTime) =>
                        updateTrip(trip.id, { requestedPickup: pickupTime })
                      }
                    />
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[95px]">
                    <InlineTimeInput
                      value={trip?.appointmentTime}
                      ariaLabel={`Appointment time for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onCommit={(appointmentTime) => updateTrip(trip.id, { appointmentTime })}
                    />
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[200px]">
                    <InlineDateTimeInput
                      value={trip?.driverArrivedAt}
                      ariaLabel={`Driver arrived time for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onCommit={(driverArrivedAt) => updateTrip(trip.id, { driverArrivedAt })}
                    />
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[200px]">
                    <InlineDateTimeInput
                      value={trip?.driverPicupAt}
                      ariaLabel={`Driver pickup time for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onCommit={(driverPicupAt) => updateTrip(trip.id, { driverPicupAt })}
                    />
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[200px]">
                    <InlineDateTimeInput
                      value={trip?.driverDropOffAt}
                      ariaLabel={`Driver drop-off time for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onCommit={(driverDropOffAt) => updateTrip(trip.id, { driverDropOffAt })}
                    />
                  </td>

                  <td className="px-4 py-3 min-w-[200px]">
                    <div className="flex items-center gap-3">
                      <Avatar
                        initials={trip?.rider?.initials || "?"}
                        src={resolveMediaUrl(trip?.rider?.profile)}
                        size="xs"
                      />
                      <p className="text-xs font-medium text-ink leading-tight whitespace-nowrap">
                        {trip?.rider?.name || "Unknown"}
                      </p>
                    </div>
                  </td>

                  {/* Mobility */}
                  <td className="px-4 py-3 whitespace-nowrap min-w-[150px]">
                    {(() => {
                      const m = (trip.mobility || "Unknown").trim();
                      const lower = m.toLowerCase();
                      if (lower.includes("wheelchair")) {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Accessibility size={13} className="shrink-0 text-indigo-600" />
                            {m}
                          </span>
                        );
                      }
                      if (lower.includes("stretcher")) {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                            <Bed size={13} className="shrink-0 text-rose-600" />
                            {m}
                          </span>
                        );
                      }
                      if (lower.includes("walker") || lower.includes("rollator")) {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Disc size={13} className="shrink-0 text-amber-600" />
                            {m}
                          </span>
                        );
                      }
                      if (lower.includes("cane")) {
                        return (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                            <Info size={13} className="shrink-0 text-amber-600" />
                            {m}
                          </span>
                        );
                      }
                      return (
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium bg-bg text-ink-3 border border-line-2">
                          <User size={13} className="shrink-0 text-ink-4" />
                          {m || "Unknown"}
                        </span>
                      );
                    })()}
                  </td>

                  <td className="px-3.5 py-3 min-w-[70px] text-center">
                    <span className="text-xs font-semibold text-ink tabular-nums">
                      {trip.passengerSeats ?? "—"}
                    </span>
                  </td>

                  <td className="px-3.5 py-3 text-center min-w-[135px]">
                    <select
                      value={trip.status}
                      aria-label={`Status for ${formatTripId(trip.id)}`}
                      disabled={inlineLockOf(trip) != null}
                      title={inlineLockOf(trip) ?? undefined}
                      onClick={(event) => event.stopPropagation()}
                      onChange={(event) => updateTrip(trip.id, { status: event.target.value })}
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold outline-none cursor-pointer transition-colors focus:ring-2 focus:ring-primary/15 ${TRIP_STATUS_STYLE[trip.status] || "text-ink-3 bg-bg"}`}
                    >
                      {TRIP_STATUS_OPTIONS.map((statusOption) => (
                        <option
                          key={statusOption.value}
                          value={statusOption.value}
                          className="text-ink bg-white"
                        >
                          {statusOption.label}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td
                    className="px-3.5 py-3 min-w-[220px]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <DriverAssignSelect
                      trip={trip}
                      drivers={drivers}
                      allTrips={trips}
                      allowUnassign
                      placeholder="Unassigned"
                      disabled={
                        inlineLockOf(trip) != null ||
                        Boolean((trip as { awaitingWillCall?: boolean }).awaitingWillCall)
                      }
                      disabledTitle={inlineLockOf(trip) ?? WILL_CALL_BEFORE_DRIVER_TOOLTIP}
                      onAssign={(driverId, clientWarnings) =>
                        updateTrip(
                          trip.id,
                          driverId ? { driverId, status: "assigned" } : { driverId: "" },
                          undefined,
                          clientWarnings,
                        )
                      }
                      className={`${INLINE_EDIT_INPUT_CLASS} w-[210px] ${trip.driverId ? "" : "text-ink-4"}`}
                    />
                    <span
                      className="hidden"
                      title={drivers.find((d: any) => String(d.id) === String(trip.driverId))?.name}
                    >
                      {drivers.find((d: any) => String(d.id) === String(trip.driverId))?.name ||
                        trip.driver?.name ||
                        "—"}
                    </span>
                  </td>

                  <td className="px-3.5 py-3 min-w-[280px]">
                    <div className="flex items-center gap-2">
                      <div className="w-2.5 h-2.5 rounded-full border-2 border-primary shrink-0" />
                      <RouteLocationLabel
                        locationRaw={trip.pickupLocationRaw}
                        displayFallback={trip?.pickupAddressText || trip?.pickup}
                      />

                      {trip?.stop || (trip?.stops && trip.stops.length > 0) ? (
                        <div className="flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded-full bg-warning/10 border border-warning/20">
                          <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
                          <span className="text-xs font-medium text-warning-dark whitespace-nowrap">
                            {Array.isArray(trip.stops)
                              ? `+${trip.stops.length} Stop${trip.stops.length > 1 ? "s" : ""}`
                              : "+1 Stop"}
                          </span>
                        </div>
                      ) : (
                        <ArrowRight size={12} className="text-ink-4 shrink-0 mx-1" />
                      )}

                      <MapPin size={13} className="text-urgent shrink-0" />
                      <RouteLocationLabel
                        locationRaw={trip.dropOffLocationRaw}
                        displayFallback={trip?.dropoffAddressText || trip?.dropoff}
                        className="text-ink-2"
                      />
                    </div>
                  </td>

                  <td
                    className="px-3.5 py-3 min-w-[130px]"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <GoogleMapsRouteButton
                      pickup={trip.pickupLocationRaw ?? trip.pickupLocation}
                      dropoff={trip.dropOffLocationRaw ?? trip.dropOffLocation}
                      stops={trip.stopAddressRaw ? [trip.stopAddressRaw] : trip.stops || []}
                    />
                  </td>

                  <td className="px-3.5 py-3 min-w-[150px]">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink max-w-[160px]">
                      <ClipboardList size={12} className="text-ink-4 shrink-0" />
                      <span className="truncate" title={trip?.tripReason || trip?.reason || ""}>
                        {trip?.tripReason || trip?.reason || "—"}
                      </span>
                    </span>
                  </td>

                  <td className="px-3.5 py-3 whitespace-nowrap min-w-[120px]">
                    <div className="flex items-center gap-1 text-xs text-ink-4">
                      {isRoundTrip(trip?.tripType || trip?.type) ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-indigo-50/70 text-indigo-700 border border-indigo-100 font-medium">
                          <Repeat size={11} className="text-indigo-600" strokeWidth={2.5} />
                          Round Trip
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-50/70 text-blue-700 border border-blue-100 font-medium">
                          <MoveRight size={11} className="text-blue-600" strokeWidth={2.5} />
                          One Way
                        </span>
                      )}
                      {trip?.isRecurring && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/5 text-primary border border-primary/15 font-medium"
                          title={(trip.recurringDays || []).join(", ")}
                        >
                          Recurring
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Funding */}
                  <td className="px-3.5 py-3 min-w-[120px]">
                    <div className="flex flex-col gap-1.5 items-start">
                      {(() => {
                        const fs = trip.fundingSource || trip.paymentMethod;
                        if (!fs) return <span className="text-xs text-ink-4">—</span>;
                        const isMedicaid = fs.toLowerCase().includes("medicaid");
                        const isMedicare = fs.toLowerCase().includes("medicare");
                        const isDSS = fs.toLowerCase().includes("dss");
                        const isSelfPay = fs.toLowerCase().includes("self");
                        const isFacility = fs.toLowerCase().includes("facility");
                        const colorClass = isMedicaid
                          ? "bg-green-50 text-green-700 border-green-200"
                          : isMedicare
                            ? "bg-blue-50 text-blue-700 border-blue-200"
                            : isDSS
                              ? "bg-purple-50 text-purple-700 border-purple-200"
                              : isSelfPay
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : isFacility
                                  ? "bg-rose-50 text-rose-700 border-rose-200"
                                  : "bg-bg text-ink-3 border-line-2";
                        return (
                          <span
                            className={`inline-flex items-center gap-1 text-xs font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${colorClass}`}
                          >
                            <DollarSign size={9} />
                            {fs}
                          </span>
                        );
                      })()}
                    </div>
                  </td>

                  <td className="px-3 py-2.5 min-w-[120px]">
                    <BookingZoneCell row={trip} />
                  </td>

                  <td className="px-3 py-2.5 text-right min-w-[72px]">
                    <BookingMilesCell row={trip} />
                  </td>

                  <td className="px-3 py-2.5 text-right min-w-[100px]">
                    <BookingCopayCell row={trip} />
                  </td>

                  <td className="px-3 py-2.5 text-right min-w-[100px]">
                    <BookingPayerChargeCell row={trip} />
                  </td>

                  <td className="px-3 py-2.5 text-right min-w-[90px]">
                    <BookingTotalCell row={trip} />
                  </td>

                  <td className="px-3.5 py-3 min-w-[140px]">
                    <span
                      className="text-xs font-medium text-ink-3 block max-w-[130px] truncate"
                      title={trip.programContext || ""}
                    >
                      {trip.programContext || "—"}
                    </span>
                  </td>

                  <td className="px-3 py-2.5">
                    <InlineTextInput
                      value={trip.tripNote || trip.notes}
                      ariaLabel={`User note for ${formatTripId(trip.id)}`}
                      onCommit={(notes) => updateTrip(trip.id, { notes })}
                      placeholder="Add note…"
                      className="w-[150px]"
                    />
                    <span className="hidden" title={trip.tripNote || trip.notes || ""}>
                      {trip.tripNote || trip.notes || "—"}
                    </span>
                  </td>

                  <td className="px-3 py-2.5">
                    <InlineTextInput
                      value={trip.internalPrivateNote || trip.privateNotes}
                      ariaLabel={`Internal note for ${formatTripId(trip.id)}`}
                      onCommit={(privateNotes) => updateTrip(trip.id, { privateNotes })}
                      placeholder="Internal note…"
                      className="w-[150px]"
                    />
                    <span
                      className="hidden"
                      title={trip.internalPrivateNote || trip.privateNotes || ""}
                    >
                      {trip.internalPrivateNote || trip.privateNotes || "—"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {filteredTrips.length === 0 && (
          <div className="p-12 text-center text-ink-4">
            <Search size={48} className="mx-auto mb-4 opacity-20" />
            <p className="font-medium text-ink">No trips found</p>
            <p className="text-sm">Try adjusting your search or filters.</p>
          </div>
        )}
        <Pagination
          currentPage={currentPage}
          totalPages={totalPages}
          totalItems={totalItems}
          itemsPerPage={itemsPerPage}
          onPageChange={onPageChange}
          onItemsPerPageChange={onItemsPerPageChange}
        />
      </Card>
    </>
  );
};
