import React, { useState } from "react";
import {
  List,
  ArrowRight,
  MapPin,
  Repeat,
  MoveRight,
  Check,
  Trash2,
  CheckCircle2,
  ClipboardList,
  Pencil,
  X,
  Accessibility,
  Bed,
  Disc,
  Info,
  User,
  Loader2,
  DollarSign,
} from "lucide-react";
import { Avatar, GoogleMapsRouteButton, Pagination, SearchInput } from "@/shared/components/ui";
import { formatUsDate } from "@/utils/helpers";
import { useGetCountyNamesQuery } from "@/redux/api/coverageApi";
import { DriverAssignSelect, WILL_CALL_BEFORE_DRIVER_TOOLTIP } from "./DriverAssignSelect";
import {
  isRoundTrip,
  resolveMediaUrl,
  tripRef,
  driverAssignPatch,
  type DriverAssignmentFilter,
} from "../utils/helpers";
import {
  BookingZoneCell,
  BookingMilesCell,
  BookingCopayCell,
  BookingPayerChargeCell,
  BookingTotalCell,
} from "./BookingPricingColumns";
import { RouteLocationLabel } from "./RouteLocationLabel";
import { RandomAssignButton } from "./RandomAssignButton";

// ── Inline edit helpers (mirrors Trip History table) ──────────────────────────
const INLINE_INPUT =
  "bg-transparent border border-transparent hover:bg-bg/70 focus:bg-white focus:ring-2 focus:ring-primary/15 rounded-lg px-1.5 py-1 text-xs font-medium text-ink outline-none transition-colors cursor-pointer";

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
const to12h = (hhmm?: string): string => {
  if (!hhmm) return "";
  const m = String(hhmm).match(/^(\d{1,2}):(\d{2})/);
  if (!m) return String(hhmm);
  let h = parseInt(m[1], 10);
  const ap = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ap}`;
};

const STATUS_OPTIONS = [
  { value: "pending_review", label: "Pending Review" },
  { value: "confirmed", label: "Confirmed" },
  { value: "assigned", label: "Assigned" },
  { value: "cancelled", label: "Cancelled" },
  { value: "no_show", label: "No Show" },
];
const STATUS_STYLE: Record<string, string> = {
  pending_review: "text-amber-700 bg-amber-50",
  confirmed: "text-primary bg-primary/5",
  assigned: "text-primary bg-primary/5",
  cancelled: "text-ink-3 bg-bg",
  no_show: "text-urgent bg-urgent/5",
};

const PENDING_TAB_STATUS_OPTIONS = STATUS_OPTIONS.filter((o) =>
  ["pending_review", "cancelled", "no_show"].includes(o.value),
);

const APPROVE_BEFORE_DRIVER_TOOLTIP = "Please approve this booking first";

const InlineTime: React.FC<{ value?: string; onCommit: (v: string) => void }> = ({
  value,
  onCommit,
}) => (
  <input
    type="time"
    value={to24h(value)}
    onClick={(e) => e.stopPropagation()}
    onChange={(e) => onCommit(e.target.value ? to12h(e.target.value) : "")}
    className={`${INLINE_INPUT} w-[118px]`}
  />
);

const InlineText: React.FC<{
  value?: string;
  onCommit: (v: string) => void;
  placeholder?: string;
  className?: string;
}> = ({ value, onCommit, placeholder, className = "" }) => {
  const [val, setVal] = useState(value ?? "");
  React.useEffect(() => {
    setVal(value ?? "");
  }, [value]);
  return (
    <input
      type="text"
      value={val}
      placeholder={placeholder}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setVal(e.target.value)}
      onBlur={() => {
        if (val !== (value ?? "")) onCommit(val);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") (e.target as HTMLInputElement).blur();
      }}
      className={`${INLINE_INPUT} placeholder:text-ink-4/60 ${className}`}
    />
  );
};

interface BookingsListProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  bookingSearch: string;
  setBookingSearch: (val: string) => void;
  countyFilter: string;
  setCountyFilter: (val: string) => void;
  assignFilter?: DriverAssignmentFilter;
  setAssignFilter?: (val: DriverAssignmentFilter) => void;
  /** Show only Will Call returns not yet scheduled. */
  willCallOnly?: boolean;
  setWillCallOnly?: (val: boolean) => void;
  pendingCount?: number;
  confirmedCount?: number;
  filteredTrips: any[];
  paginatedBookings: any[];
  selectedTrips: string[];
  toggleSelectAll: () => void;
  toggleSelectTrip: (id: string) => void;
  openBooking: (id: string) => void;
  selectedBookingId: string | null;
  handleApprove: (id: string) => void;
  setIsAssigning: (val: boolean) => void;
  currentPage: number;
  totalPages: number;
  itemsPerPage: number;
  setItemsPerPage: (size: number) => void;
  setCurrentPage: (page: number) => void;
  trips: any[];
  drivers: any[];
  totalItems?: number;
  setSelectedTrips: (trips: string[]) => void;
  handleBulkAction: (action: string) => void;
  /** Toolbar "Assign": one confirm and one toast for all selected trips. */
  bulkAssign?: (driverId: string, ids: string[], clientWarnings?: string[]) => void;
  /** `clientWarnings`: the driver picker's checks, shown inside the one result toast. */
  updateTrip: (
    id: string,
    patch: Record<string, any>,
    skipConfirm?: boolean,
    clientWarnings?: string[],
  ) => void;
  onEditTrip: (id: string) => void;
  /** Locate this booking's vehicle on the side map. */
  onRowSelect?: (id: string | null) => void;
  selectedMapId?: string | null;
  isFetching?: boolean;
}

export const BookingsList: React.FC<BookingsListProps> = ({
  activeTab,
  setActiveTab,
  bookingSearch,
  setBookingSearch,
  countyFilter,
  setCountyFilter,
  assignFilter = "",
  setAssignFilter,
  willCallOnly = false,
  setWillCallOnly,
  pendingCount,
  confirmedCount,

  filteredTrips,
  paginatedBookings,
  selectedTrips,
  toggleSelectAll,
  toggleSelectTrip,
  openBooking,
  selectedBookingId,
  handleApprove,
  setIsAssigning,
  currentPage,
  totalPages,
  itemsPerPage,
  setItemsPerPage,
  setCurrentPage,
  trips,
  drivers,
  totalItems,
  setSelectedTrips,
  handleBulkAction,
  bulkAssign,
  updateTrip,
  onEditTrip,
  onRowSelect,
  selectedMapId,
  isFetching,
}) => {
  const { data: countyNamesResponse } = useGetCountyNamesQuery();
  const countiesList = (countyNamesResponse?.data || []).filter((c) => c.isActive !== false);

  return (
    <div className="flex flex-col flex-1 min-h-0 gap-4">
      <div className="flex items-center gap-1 border-b border-line-2 shrink-0">
        <button
          className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${activeTab === "pending" ? "border-primary text-primary" : "border-transparent text-ink-4 hover:text-ink hover:border-line-2"}`}
          onClick={() => {
            setActiveTab("pending");
            setCurrentPage(1);
            openBooking("");
            setSelectedTrips([]);
          }}
        >
          <List size={16} /> Pending Review{" "}
          {pendingCount != null && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                activeTab === "pending" ? "bg-primary text-white" : "bg-line-2 text-ink-3"
              }`}
            >
              {pendingCount}
            </span>
          )}
        </button>
        <button
          className={`pb-4 px-1 border-b-2 font-medium text-sm transition-colors flex items-center gap-2 ${activeTab === "confirmed" ? "border-primary text-primary" : "border-transparent text-ink-4 hover:text-ink hover:border-line-2"}`}
          onClick={() => {
            setActiveTab("confirmed");
            setCurrentPage(1);
            openBooking("");
            setSelectedTrips([]);
          }}
        >
          Ready to Assign{" "}
          {confirmedCount != null && (
            <span
              className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                activeTab === "confirmed" ? "bg-primary text-white" : "bg-line-2 text-ink-3"
              }`}
            >
              {confirmedCount}
            </span>
          )}
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <SearchInput
          className="w-full sm:w-72"
          placeholder="Search rider or ID..."
          paramName="searchTerm"
          value={bookingSearch}
          onSearchChange={(debouncedVal) => {
            setBookingSearch(debouncedVal);
            setCurrentPage(1);
          }}
        />
        {isFetching && (
          <Loader2
            className="text-primary animate-spin shrink-0"
            size={18}
            aria-label="Updating results"
          />
        )}
        <div className="flex items-center gap-2">
          <MapPin size={12} className="text-ink-4" />
          <span className="text-xs text-ink-4" id="funding-source-filter-label">
            Funding Source
          </span>
          <select
            aria-labelledby="funding-source-filter-label"
            value={countyFilter}
            onChange={(e) => setCountyFilter(e.target.value)}
            className="py-2 pl-3 pr-8 text-xs font-medium bg-white border outline-none appearance-none cursor-pointer border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary h-9"
          >
            <option value="all">All Funding Sources</option>
            {countiesList.map((county) => (
              <option key={county._id} value={county._id}>
                {county.name || county._id}
              </option>
            ))}
          </select>
        </div>
        {activeTab === "confirmed" && setAssignFilter && (
          <div className="flex items-center gap-2">
            <User size={12} className="text-ink-4" />
            <span className="text-xs text-ink-4">Driver</span>
            <select
              value={assignFilter}
              onChange={(e) => setAssignFilter(e.target.value as DriverAssignmentFilter)}
              className="py-2 pl-3 pr-8 text-xs font-medium bg-white border outline-none appearance-none cursor-pointer border-line rounded-xl text-ink focus:ring-2 focus:ring-primary/10 focus:border-primary h-9"
            >
              <option value="">All</option>
              <option value="unassigned">Unassigned</option>
              <option value="assigned">Assigned</option>
            </select>
          </div>
        )}
        {setWillCallOnly && (
          <button
            type="button"
            onClick={() => setWillCallOnly(!willCallOnly)}
            aria-pressed={willCallOnly}
            className={`h-9 px-3 text-xs font-medium border rounded-xl transition-colors ${
              willCallOnly
                ? "bg-amber-50 border-amber-300 text-amber-700"
                : "bg-white border-line text-ink-3 hover:border-amber-300 hover:text-amber-700"
            }`}
          >
            Will Call pending
          </button>
        )}
        {activeTab === "confirmed" && (
          <RandomAssignButton
            className="ml-auto"
            countyFilter={countyFilter}
            selectedTrips={selectedTrips}
            onAssigned={() => setSelectedTrips([])}
          />
        )}
      </div>

      <div className="flex flex-col flex-1 min-h-0 overflow-hidden bg-white border shadow-sm border-line-2 rounded-xl">
        {/* Bulk-action bar — consistent with Trip History; appears on selection */}
        {selectedTrips.length > 0 && (
          <div className="flex items-center gap-3 px-4 py-2.5 bg-primary-tint/40 border-b border-primary/20    duration-200 shrink-0">
            <span className="text-xs font-semibold text-primary-dark whitespace-nowrap">
              {selectedTrips.length} selected
            </span>
            <div className="w-px h-4 bg-primary/20" />

            {activeTab === "confirmed" && (
              <div className="flex items-center gap-1.5 min-w-[220px]">
                <span className="text-xs text-ink-4 whitespace-nowrap">Assign</span>
                <DriverAssignSelect
                  drivers={drivers}
                  allTrips={trips}
                  allowUnassign={false}
                  placeholder="Search driver…"
                  onAssign={(driverId: string, clientWarnings: string[] = []) => {
                    if (!driverId) return;
                    if (bulkAssign) {
                      // One confirm + one toast for the whole selection (Will Call
                      // returns are skipped there).
                      bulkAssign(driverId, selectedTrips, clientWarnings);
                      return;
                    }
                    // A Will Call return gets a driver only after dispatch activates it.
                    selectedTrips
                      .filter((id) => !trips.find((t: any) => String(t.id) === String(id))?.awaitingWillCall)
                      .forEach((id) =>
                        updateTrip(id, driverAssignPatch(driverId), undefined, clientWarnings),
                      );
                    setSelectedTrips([]);
                  }}
                  className="bg-white border border-line rounded-lg py-1.5 px-2.5 text-xs font-medium text-ink outline-none focus:ring-2 focus:ring-primary/15 min-w-[180px]"
                />
              </div>
            )}

            {activeTab === "pending" && (
              <button
                type="button"
                onClick={() => handleBulkAction("approve")}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-accent text-white text-xs font-semibold hover:bg-accent-dark transition-colors shadow-sm"
              >
                <Check size={13} /> Approve
              </button>
            )}

            <button
              type="button"
              onClick={() => handleBulkAction("cancel")}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-urgent bg-urgent/5 hover:bg-urgent/10 border border-urgent/15 transition-colors"
            >
              <Trash2 size={13} /> Cancel trips
            </button>

            <button
              type="button"
              onClick={() => setSelectedTrips([])}
              className="ml-auto inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-ink-3 hover:bg-white hover:text-ink transition-colors"
            >
              <X size={13} /> Clear
            </button>
          </div>
        )}

        {filteredTrips.length > 0 ? (
          <>
            <p className="shrink-0 border-b border-line-2 px-4 py-2 text-xs text-ink-4">
              Click a row to show the trip on the map. Tick its box to select it for a bulk action.
              {activeTab === "confirmed" ? " Sorted by service date, soonest first." : ""}
            </p>
            <div className="flex-1 min-h-0 overflow-auto">
              <table className="w-full text-left">
                <thead className="sticky top-0 z-10 border-b bg-bg border-line-2">
                  <tr className="border-b border-line-2 bg-bg/50">
                    {/* Both tabs: bulk approve / assign / cancel. */}
                    {(
                      <th className="pl-4 pr-2 py-2.5 w-8">
                        <input
                          type="checkbox"
                          className="w-4 h-4 transition-colors rounded cursor-pointer border-line-2 text-primary focus:ring-primary/20"
                          checked={
                            paginatedBookings.length > 0 &&
                            paginatedBookings.every((b: any) => selectedTrips.includes(b.id))
                          }
                          onChange={toggleSelectAll}
                        />
                      </th>
                    )}
                    <th className="px-3.5 py-3 type-th whitespace-nowrap">Actions</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">Trip ID</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[90px]">Date</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[105px]">
                      Pickup Time
                    </th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[95px]">Appt</th>
                    <th className="px-4 py-3 type-th whitespace-nowrap min-w-[200px]">Rider</th>
                    <th className="px-4 py-3 type-th whitespace-nowrap min-w-[150px]">Mobility</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[70px] text-center">
                      Seats
                    </th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[140px]">Program</th>
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[130px]">Auth ID</th> */}
                    <th className="px-3.5 py-3 type-th whitespace-nowrap text-center min-w-[135px]">
                      Status
                    </th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[220px]">Driver</th>
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[95px]">Run</th> */}
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[280px]">Route</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[130px]">Map</th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[150px]">
                      Trip Reason
                    </th>
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[90px]">Distance</th> */}
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[120px]">
                      Trip Type
                    </th>
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[110px]">Dispatch Time</th> */}
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[100px]">Perform</th> */}
                    {/* <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[110px]">Arrival Time</th> */}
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
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[150px]">
                      User Note
                    </th>
                    <th className="px-3.5 py-3 type-th whitespace-nowrap min-w-[160px]">
                      Dispatcher/Admin Note
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2">
                  {paginatedBookings.map((booking: any) => (
                    <tr
                      key={booking.id}
                      data-booking-row={booking.id}
                      onClick={() => onRowSelect?.(booking.id)}
                      className={`border-b border-line-2 transition-colors cursor-pointer ${selectedMapId === booking.id ? "bg-primary-tint/40 ring-1 ring-inset ring-primary/30" : selectedTrips.includes(booking.id) ? "bg-accent-light/10" : "hover:bg-bg/50"} ${booking.isUrgent ? "border-l-4 border-l-urgent border-urgent/30 bg-urgent-light/10" : ""}`}
                    >
                      {(
                        <td className="py-3 pl-4 pr-2" onClick={(e) => e.stopPropagation()}>
                          <input
                            type="checkbox"
                            checked={selectedTrips.includes(booking.id)}
                            onChange={() => toggleSelectTrip(booking.id)}
                            className="w-4 h-4 rounded cursor-pointer border-line text-primary"
                          />
                        </td>
                      )}

                      {/* Actions */}
                      <td className="px-3.5 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center gap-1.5">
                          {activeTab === "pending" && (
                            <button
                              title="Approve"
                              className="p-2 transition-colors text-accent hover:bg-accent-light rounded-xl"
                              onClick={() => handleApprove(booking.id)}
                            >
                              <Check size={16} />
                            </button>
                          )}
                          <button
                            title="Edit ride details"
                            className="p-2 transition-colors text-ink-4 hover:text-primary hover:bg-primary/10 rounded-xl"
                            onClick={() => onEditTrip(booking.id)}
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            title="Cancel / delete ride"
                            className="p-2 transition-colors text-ink-4 hover:text-urgent hover:bg-urgent/10 rounded-xl"
                            onClick={() => updateTrip(booking.id, { status: "cancelled" })}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>

                      {/* Trip ID */}
                      <td className="px-3.5 py-3 min-w-[120px]">
                        <div className="flex flex-col gap-1.5 items-start">
                          <span className="text-xs text-ink-3 whitespace-nowrap">
                            {tripRef(booking)}
                          </span>
                          {selectedMapId === booking.id && (
                            <span className="inline-flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 text-xs font-semibold text-primary whitespace-nowrap">
                              <MapPin size={11} /> On map
                            </span>
                          )}
                          {booking.legLabel && (
                            <span className="text-xs font-medium text-ink-4 whitespace-nowrap">
                              Round trip · {booking.legLabel}
                            </span>
                          )}
                          {booking.awaitingWillCall && (
                            <span
                              className={`text-xs font-semibold px-1.5 py-0.5 rounded whitespace-nowrap ${
                                booking.willCallStatus === "requested"
                                  ? "bg-urgent/10 text-urgent"
                                  : "bg-amber-50 text-amber-700"
                              }`}
                            >
                              {booking.willCallStatus === "requested"
                                ? "Will Call · rider ready"
                                : "Awaiting Will Call"}
                            </span>
                          )}
                          {booking.isUrgent && (
                            <span className="bg-urgent text-white text-xs font-medium px-1.5 py-0.5 rounded uppercase shadow-sm shadow-urgent/30">
                              URGENT
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Date */}
                      <td className="px-3.5 py-3 whitespace-nowrap min-w-[90px]">
                        <span className="text-xs font-medium text-ink whitespace-nowrap">
                          {booking?.serviceDate
                            ? formatUsDate(booking.serviceDate)
                            : booking?.scheduledTime
                              ? formatUsDate(booking.scheduledTime)
                              : "-"}
                        </span>
                      </td>

                      {/* Pickup Time (editable) */}
                      <td className="px-3.5 py-3 whitespace-nowrap min-w-[105px]">
                        {booking.awaitingWillCall ? (
                          // Setting a time here activates the Will Call return.
                          <div className="flex flex-col gap-0.5">
                            <span className="text-xs font-semibold text-amber-700">WILL CALL</span>
                            <InlineTime
                              value=""
                              onCommit={(v) =>
                                updateTrip(booking.id, { requestedPickup: v, pickupTimeSource: "manual" })
                              }
                            />
                          </div>
                        ) : (
                          <InlineTime
                            value={booking?.pickupTime || booking?.requestedPickup || ""}
                            onCommit={(v) =>
                                updateTrip(booking.id, { requestedPickup: v, pickupTimeSource: "manual" })
                              }
                          />
                        )}
                      </td>

                      {/* Appt (editable) */}
                      <td className="px-3.5 py-3 whitespace-nowrap min-w-[95px]">
                        {booking.legRole === "return" ? (
                          // A return leg has no appointment.
                          <span className="text-xs text-ink-4">—</span>
                        ) : (
                          <InlineTime
                            value={booking?.appointmentTime}
                            onCommit={(v) => updateTrip(booking.id, { appointmentTime: v })}
                          />
                        )}
                      </td>

                      {/* Rider */}
                      <td className="px-4 py-3 min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <Avatar
                            initials={booking?.rider?.initials || "?"}
                            src={resolveMediaUrl(booking?.rider?.profile)}
                            size="xs"
                          />
                          <p className="text-xs font-medium leading-tight text-ink whitespace-nowrap">
                            {booking?.rider?.name || "Unknown"}
                          </p>
                        </div>
                      </td>

                      {/* Mobility */}
                      <td className="px-4 py-3 whitespace-nowrap min-w-[150px]">
                        {(() => {
                          const m = (booking?.mobility || "Unknown").trim();
                          const lower = m.toLowerCase();
                          if (lower.includes("wheelchair")) {
                            return (
                              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Accessibility size={13} className="text-indigo-600 shrink-0" />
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

                      {/* Passenger seats */}
                      <td className="px-3.5 py-3 min-w-[70px] text-center">
                        <span className="text-xs font-semibold text-ink tabular-nums">
                          {booking.passengerSeats ?? "—"}
                        </span>
                      </td>

                      {/* Program context */}
                      <td className="px-3.5 py-3 min-w-[140px]">
                        <span
                          className="text-xs font-medium text-ink-3 block max-w-[130px] truncate"
                          title={booking.programContext || ""}
                        >
                          {booking.programContext || "—"}
                        </span>
                      </td>

                      {/* Auth ID */}
                      {/* <td className="px-3.5 py-3 min-w-[130px]">
                        <span className="text-xs text-ink-3 whitespace-nowrap" title={booking.authorizationId || booking.authId || ''}>{booking.authorizationId || booking.authId || '—'}</span>
                      </td> */}

                      {/* Status (editable) */}
                      <td className="px-3.5 py-3 text-center min-w-[135px]">
                        <select
                          value={booking.status}
                          onClick={(e) => e.stopPropagation()}
                          onChange={(e) => updateTrip(booking.id, { status: e.target.value })}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold outline-none cursor-pointer transition-colors focus:ring-2 focus:ring-primary/15 ${STATUS_STYLE[booking.status] || "text-ink-3 bg-bg"}`}
                        >
                          {(activeTab === "pending"
                            ? PENDING_TAB_STATUS_OPTIONS
                            : STATUS_OPTIONS
                          ).map((o) => (
                            <option key={o.value} value={o.value} className="bg-white text-ink">
                              {o.label}
                            </option>
                          ))}
                        </select>
                      </td>

                      <td
                        className="px-3.5 py-3 min-w-[220px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DriverAssignSelect
                          trip={booking}
                          drivers={drivers}
                          allTrips={trips}
                          disabled={activeTab === "pending" || Boolean(booking.awaitingWillCall)}
                          disabledTitle={
                            booking.awaitingWillCall
                              ? WILL_CALL_BEFORE_DRIVER_TOOLTIP
                              : APPROVE_BEFORE_DRIVER_TOOLTIP
                          }
                          onAssign={(driverId: string, clientWarnings: string[] = []) =>
                            updateTrip(
                              booking.id,
                              driverAssignPatch(driverId),
                              undefined,
                              clientWarnings,
                            )
                          }
                          className={`${INLINE_INPUT} w-[210px] ${booking.driverId ? "" : "text-ink-4"}`}
                        />
                      </td>

                      {/* Run */}
                      {/* <td className="px-3.5 py-3 min-w-[95px]">
                        <InlineText value={booking.driverRun} onCommit={(v) => updateTrip(booking.id, { driverRun: v })} placeholder="—" className="w-[84px] " />
                      </td> */}

                      {/* Route */}
                      <td className="px-3.5 py-3 min-w-[280px]">
                        <div className="flex items-center gap-2">
                          <div className="w-2.5 h-2.5 rounded-full border-2 border-primary shrink-0" />
                          <RouteLocationLabel
                            locationRaw={booking.pickupLocationRaw}
                            displayFallback={booking?.pickupAddressText || booking?.pickup}
                          />

                          {/* Intermediate Stop Indicator */}
                          {booking?.stop || (booking?.stops && booking.stops.length > 0) ? (
                            <div className="flex items-center gap-1 mx-1 px-1.5 py-0.5 rounded-full bg-warning/10 border border-warning/20">
                              <span className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
                              <span className="text-xs font-medium text-warning-dark whitespace-nowrap">
                                {Array.isArray(booking.stops)
                                  ? `+${booking.stops.length} Stop${booking.stops.length > 1 ? "s" : ""}`
                                  : "+1 Stop"}
                              </span>
                            </div>
                          ) : (
                            <ArrowRight size={12} className="mx-1 text-ink-4 shrink-0" />
                          )}

                          <MapPin size={13} className="text-urgent shrink-0" />
                          <RouteLocationLabel
                            locationRaw={booking.dropOffLocationRaw}
                            displayFallback={booking?.dropoffAddressText || booking?.dropoff}
                            className="text-ink-2"
                          />
                        </div>
                      </td>

                      <td
                        className="px-3.5 py-3 min-w-[130px]"
                        onClick={(event) => event.stopPropagation()}
                      >
                        <GoogleMapsRouteButton
                          pickup={booking.pickupLocationRaw ?? booking.pickupLocation}
                          dropoff={booking.dropOffLocationRaw ?? booking.dropOffLocation}
                          stops={
                            booking.stopAddressRaw ? [booking.stopAddressRaw] : booking.stops || []
                          }
                        />
                      </td>

                      {/* Trip Reason */}
                      <td className="px-3.5 py-3 min-w-[150px]">
                        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink max-w-[160px]">
                          <ClipboardList size={12} className="text-ink-4 shrink-0" />
                          <span
                            className="truncate"
                            title={booking?.tripReason || booking?.reason || ""}
                          >
                            {booking?.tripReason || booking?.reason || "—"}
                          </span>
                        </span>
                      </td>

                      {/* Distance (editable) */}
                      {/* <td className="px-3.5 py-3 min-w-[90px]">
                        <InlineText
                          value={booking?.distance || (booking?.miles ? `${booking.miles} mi` : '')}
                          onCommit={(v) => updateTrip(booking.id, { distance: v })}
                          placeholder="—"
                          className="w-[72px]"
                        />
                      </td> */}

                      {/* Trip Type */}
                      <td className="px-3.5 py-3 whitespace-nowrap min-w-[120px]">
                        <div className="flex items-center gap-1 text-xs text-ink-4">
                          {isRoundTrip(booking?.tripType || booking?.type) ? (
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
                          {booking?.isRecurring && (
                            <span
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/5 text-primary border border-primary/15 font-medium"
                              title={(booking.recurringDays || []).join(", ")}
                            >
                              Recurring
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Dispatch Time (filled once dispatched) */}
                      {/* <td className="px-3.5 py-3 whitespace-nowrap min-w-[110px]">
                        <InlineTime value={booking?.dispatchTime} onCommit={(v) => updateTrip(booking.id, { dispatchTime: v })} />
                      </td> */}

                      {/* Perform / departure */}
                      {/* <td className="px-3.5 py-3 whitespace-nowrap min-w-[100px]">
                        <InlineTime value={booking?.departureTime || booking?.actualPickup} onCommit={(v) => updateTrip(booking.id, { departureTime: v })} />
                      </td> */}

                      {/* Arrival Time */}
                      {/* <td className="px-3.5 py-3 whitespace-nowrap min-w-[110px]">
                        <InlineTime value={booking?.arrivalTime || booking?.actualDropoff} onCommit={(v) => updateTrip(booking.id, { arrivalTime: v })} />
                      </td> */}

                      {/* Funding */}
                      <td className="px-3.5 py-3 min-w-[120px]">
                        <div className="flex flex-col gap-1.5 items-start">
                          {(() => {
                            const fs = booking.fundingSource || booking.paymentMethod;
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
                        <BookingZoneCell row={booking} />
                      </td>

                      <td className="px-3 py-2.5 text-right min-w-[72px]">
                        <BookingMilesCell row={booking} />
                      </td>

                      <td className="px-3 py-2.5 text-right min-w-[100px]">
                        <BookingCopayCell row={booking} />
                      </td>

                      <td className="px-3 py-2.5 text-right min-w-[100px]">
                        <BookingPayerChargeCell row={booking} />
                      </td>

                      <td className="px-3 py-2.5 text-right min-w-[90px]">
                        <BookingTotalCell row={booking} />
                      </td>

                      {/* User Note (from rider app) */}
                      <td className="px-3 py-2.5">
                        <InlineText
                          value={booking.tripNote || booking.notes}
                          onCommit={(v) => updateTrip(booking.id, { notes: v })}
                          placeholder="Add note…"
                          className="w-[150px]"
                        />
                      </td>

                      {/* Dispatcher/Admin Note (internal) */}
                      <td className="px-3 py-2.5">
                        <InlineText
                          value={booking.internalPrivateNote || booking.privateNotes}
                          onCommit={(v) => updateTrip(booking.id, { privateNotes: v })}
                          placeholder="Internal note…"
                          className="w-[150px]"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="shrink-0">
              <Pagination
                currentPage={currentPage}
                totalPages={totalPages}
                totalItems={totalItems ?? filteredTrips.length}
                itemsPerPage={itemsPerPage}
                onPageChange={setCurrentPage}
                onItemsPerPageChange={(size) => {
                  setItemsPerPage(size);
                  setCurrentPage(1);
                }}
              />
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center flex-1 py-20 text-ink-4">
            <CheckCircle2 size={48} className="mb-4 opacity-20" />
            <p className="font-medium text-ink">Queue Empty</p>
            <p className="text-sm">No bookings match your criteria.</p>
          </div>
        )}
      </div>
    </div>
  );
};
