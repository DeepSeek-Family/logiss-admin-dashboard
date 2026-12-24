import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Phone,
  MessageSquare,
  AlertTriangle,
  ChevronRight,
  Truck,
  Plus,
  Minus,
  Battery,
  Wifi,
  Loader2,
  ExternalLink,
  MoveRight,
  MapPin,
  X,
  Repeat,
  Search,
  Star,
  Mail,
  ShieldCheck,
  CalendarClock,
  Maximize2,
  Navigation,
  Clock,
  ChevronLeft,
  User,
  Check,
} from "lucide-react";
import { actionToast } from "@/shared/feedback/actionToast";
import { Card, Avatar, Badge, Button, TripStatusBadge } from "@/shared/components/ui";
import { RouteLocationLabel } from "@/features/bookings/components/RouteLocationLabel";
import { useDrivers } from "@/hooks/useDrivers";
import { tripTypeLabel } from "@/utils/helpers";
import {
  mapApiBooking,
  tripRef,
  tripVehicleDisplay,
  tripVehicleLine,
} from "@/features/bookings/utils/helpers";
import { useGetLiveDriversQuery } from "@/redux/api/driverTrackingApi";
import { useGetTripActivitiesQuery } from "@/redux/api/tripActivityApi";
import { LIVE_TRIPS_POLL_MS, useGetLiveTripsQuery } from "./api/liveTripsApi";
import {
  driverLocationState,
  liveActivityRows,
  liveTripDay,
  orDash,
  splitLiveTrips,
} from "./utils/liveTrips";
import {
  EmergencyProtocolModal,
  LiveTripRiderProfile,
  LiveTripDriverProfile,
  QuickDispatchModal,
  TripFocusMode,
  TripMap,
} from "@/features/liveTrips";

/** Same look as the Urgent mark: a trip from an earlier day still open. */
const OverdueMark = () => (
  <span className="bg-urgent text-white text-xs font-medium px-1.5 py-0.5 rounded">Overdue</span>
);

const LiveTrips = ({ role }: { role?: string | null }) => {
  const navigate = useNavigate();
  const [selectedTripId, setSelectedTripId] = useState<string>("");
  const [selectedDriverProfile, setSelectedDriverProfile] = useState<any>(null);
  const [showEmergencyModal, setShowEmergencyModal] = useState(false);
  const [isFullView, setIsFullView] = useState(false);
  const [dispatchModalTrip, setDispatchModalTrip] = useState<any>(null);

  // QA round 5 #1: every trip with a driver that is not finished (GET /booking/live).
  const {
    data: liveBookings,
    isLoading: tripsLoading,
    isError: tripsError,
  } = useGetLiveTripsQuery(undefined, { pollingInterval: LIVE_TRIPS_POLL_MS });
  const { drivers, loading: driversLoading } = useDrivers();
  const { data: liveDriverData } = useGetLiveDriversQuery(undefined, {
    pollingInterval: LIVE_TRIPS_POLL_MS,
  });
  const liveDrivers = liveDriverData?.drivers;

  const trips = useMemo(() => (liveBookings ?? []).map(mapApiBooking), [liveBookings]);
  const loading = tripsLoading || driversLoading;

  // Client 23 Dec: open trips from earlier days are listed apart, under "Overdue",
  // until dispatch closes them; closed trips leave the page on the next refresh.
  const { overdue: overdueTrips, current: currentTrips } = splitLiveTrips<any>(trips);
  const activeTrips = [...overdueTrips, ...currentTrips];

  // A trip that finished drops out of the list and out of the detail card.
  const selectedTrip =
    activeTrips.find((t: any) => t?.id === selectedTripId) ||
    currentTrips[0] ||
    overdueTrips[0] ||
    null;
  const selectedDriver = selectedTrip
    ? (drivers || []).find((d: any) => d?.id === selectedTrip.driverId)
    : null;
  const driverNameOf = (trip: any) =>
    trip?.driverName ||
    (drivers || []).find((d: any) => d.id === trip?.driverId)?.name ||
    "Unassigned";

  // QA round 5 #2: the real driver steps of the selected trip, not a fixed list.
  const { data: activityData, isError: activityError } = useGetTripActivitiesQuery(
    { bookingId: selectedTrip?.id, limit: 50 },
    { skip: !selectedTrip?.id, pollingInterval: LIVE_TRIPS_POLL_MS },
  );
  const activityRows = selectedTrip ? liveActivityRows(activityData?.data) : [];
  const selectedDay = liveTripDay(selectedTrip?.serviceDate);

  const [driverSearch, setDriverSearch] = useState("");
  const [selectedRiderProfile, setSelectedRiderProfile] = useState<any>(null);

  const filteredDrivers = (drivers || []).filter(
    (d: any) =>
      d?.onDuty &&
      (d?.name?.toLowerCase().includes(driverSearch.toLowerCase()) ||
        d?.id?.toLowerCase().includes(driverSearch.toLowerCase())),
  );

  // Sort: Put the original driver at the top if they match search or if no search
  const sortedDrivers = [...filteredDrivers].sort((a, b) => {
    if (a.id === dispatchModalTrip?.driverId) return -1;
    if (b.id === dispatchModalTrip?.driverId) return 1;
    return 0;
  });

  const handleQuickDispatch = (_driverId: string) => {
    actionToast({
      key: `dispatch:${dispatchModalTrip.tripId}`,
      ok: true,
      title: `Trip ${dispatchModalTrip.tripId} dispatched to driver`,
    });
    setDispatchModalTrip(null);
    setDriverSearch("");
  };

  const renderTripCard = (trip: any) => {
    const day = liveTripDay(trip.serviceDate);
    return (
      <Card
        key={trip.id}
        hover
        onClick={() => setSelectedTripId(trip.id)}
        className={`p-4 cursor-pointer transition-colors ${selectedTripId === trip.id ? "border-primary ring-1 ring-primary/10 shadow-sm" : ""} ${trip.isUrgent ? "border-l-2 border-l-urgent" : ""}`}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <span className="text-xs text-ink-4">{tripRef(trip)}</span>
            {trip.isUrgent && (
              <span className="bg-urgent text-white text-xs font-medium px-1.5 py-0.5 rounded">
                Urgent
              </span>
            )}
            {day.overdue && <OverdueMark />}
          </div>
          <TripStatusBadge status={trip.status} />
        </div>

        <div className="flex items-center gap-2 mb-3">
          <Avatar initials={trip?.rider?.initials || "?"} size="xs" />
          <span className="text-sm font-medium text-ink truncate">
            {trip?.rider?.name || "Unknown"}
          </span>
        </div>

        <div className="flex items-center justify-between text-xs text-ink-4">
          <div className="flex items-center gap-1.5">
            <Truck size={11} className="shrink-0" />
            <span className="truncate">{driverNameOf(trip)}</span>
            {driverLocationState(trip.driverId, liveDrivers).kind === "none" && (
              <span className="shrink-0 rounded bg-bg px-1.5 py-0.5 text-ink-4 border border-line-2">
                No location
              </span>
            )}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {day.showDate && (
              <span className={day.overdue ? "text-urgent font-medium" : ""}>
                {day.dateLabel}
              </span>
            )}
            <span>{orDash(trip.requestedPickup)}</span>
            <span className="text-primary font-medium">
              {orDash(trip.appointmentTime)}
            </span>
          </div>
        </div>
      </Card>
    );
  };

  if (loading && trips.length === 0) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
          <p className="text-sm text-ink-4">Loading Live Trips...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6   duration-500">
      {/* Side Profile Drawer for Rider */}
      <LiveTripRiderProfile
        profile={selectedRiderProfile}
        onClose={() => setSelectedRiderProfile(null)}
      />

      {/* Side Profile Drawer for Driver */}
      <LiveTripDriverProfile
        profile={selectedDriverProfile}
        onClose={() => setSelectedDriverProfile(null)}
      />

      {showEmergencyModal && (
        <EmergencyProtocolModal onClose={() => setShowEmergencyModal(false)} />
      )}

      <QuickDispatchModal
        dispatchModalTrip={dispatchModalTrip}
        setDispatchModalTrip={setDispatchModalTrip}
        driverSearch={driverSearch}
        setDriverSearch={setDriverSearch}
        sortedDrivers={sortedDrivers}
        handleQuickDispatch={handleQuickDispatch}
        setSelectedRiderProfile={setSelectedRiderProfile}
        setSelectedDriverProfile={setSelectedDriverProfile}
      />

      <div>
        <h1 className="type-page-title">Live Trips</h1>
        <p className="text-sm text-ink-4 mt-0.5">
          {tripsError
            ? "Could not load live trips"
            : `${activeTrips.length} active ${activeTrips.length === 1 ? "trip" : "trips"}${
                overdueTrips.length > 0 ? ` · ${overdueTrips.length} overdue` : ""
              }`}
        </p>
      </div>

      <div className="flex-1 grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left Column: Trip List */}
        <div className="xl:col-span-4 flex flex-col gap-5 overflow-y-auto pr-1 max-h-96 xl:max-h-none xl:h-[calc(100vh-200px)] scrollbar-hide">
          {overdueTrips.length > 0 && (
            <section className="space-y-2" aria-label="Overdue trips">
              <p className="text-xs text-urgent font-medium px-1 mb-1">
                Overdue ({overdueTrips.length})
              </p>
              {overdueTrips.map(renderTripCard)}
            </section>
          )}

          <section className="space-y-2">
            <p className="text-xs text-ink-4 px-1 mb-1">Today ({currentTrips.length})</p>
            {currentTrips.length > 0 ? (
              currentTrips.map(renderTripCard)
            ) : (
              <div className="p-8 text-center bg-bg rounded-xl border border-line-2">
                <p className="text-xs text-ink-4">No active trips today</p>
              </div>
            )}
          </section>

          <section className="space-y-2">
            <p className="text-xs text-ink-4 px-1 mb-1">Will Call Standby</p>
            <Card className="p-4 border border-line-2 bg-bg/40">
              <p className="text-xs text-ink-4 text-center py-2">
                Will-call queue will appear here when the API provides standby trips.
              </p>
            </Card>
          </section>
        </div>

        {/* Right Column: Map & Detail */}
        <div className="xl:col-span-8 min-w-0 flex flex-col gap-5 overflow-hidden">
          {/* Map */}
          <TripMap
            drivers={drivers}
            trips={trips}
            selectedDriver={selectedDriver}
            selectedTrip={selectedTrip}
            setSelectedTripId={setSelectedTripId}
          />

          {/* Trip Detail Card */}
          {selectedTrip && (
            <Card className="p-5">
              {/* Header */}
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-xs text-ink-4">{tripRef(selectedTrip)}</span>
                  <TripStatusBadge status={selectedTrip.status} />
                  <span className="text-xs text-ink-4">
                    Pickup {selectedDay.showDate && `${selectedDay.dateLabel} `}
                    {orDash(selectedTrip.requestedPickup)}
                  </span>
                  {selectedDay.overdue && <OverdueMark />}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setIsFullView(true)}
                    className="p-1.5 rounded-lg border border-line-2 text-ink-4 hover:text-primary hover:border-primary transition-colors"
                    title="Focus Mode"
                  >
                    <Maximize2 size={14} />
                  </button>
                  <Button
                    variant="danger"
                    size="sm"
                    icon={AlertTriangle}
                    onClick={() => setShowEmergencyModal(true)}
                  >
                    Emergency
                  </Button>
                </div>
              </div>

              {/* Passenger + Driver */}
              <div className="grid grid-cols-2 gap-3 mb-4">
                <div
                  className="flex items-center gap-3 p-3 rounded-xl bg-bg hover:bg-bg/80 cursor-pointer transition-colors group"
                  onClick={() =>
                    setSelectedRiderProfile({
                      ...selectedTrip.rider,
                      mobility: selectedTrip.mobility,
                    })
                  }
                >
                  <Avatar initials={selectedTrip.rider.initials} size="sm" className="shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs text-ink-4 mb-0.5">Passenger</p>
                    <p className="text-sm font-medium text-ink truncate">
                      {selectedTrip.rider.name}
                    </p>
                    <Badge variant="primary" className="text-xs mt-1">
                      {selectedTrip.mobility}
                    </Badge>
                  </div>
                </div>

                <div
                  className="flex items-center gap-3 p-3 rounded-xl bg-bg hover:bg-bg/80 cursor-pointer transition-colors group"
                  onClick={() => setSelectedDriverProfile(selectedDriver)}
                >
                  <Avatar
                    initials={selectedDriver?.initials || "??"}
                    size="sm"
                    className="shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs text-ink-4 mb-0.5">Driver</p>
                    <p className="text-sm font-medium text-ink truncate">
                      {selectedDriver?.name || driverNameOf(selectedTrip)}
                    </p>
                    <p className="text-xs text-ink-4">
                      {driverLocationState(selectedTrip.driverId, liveDrivers).label}
                    </p>
                    <span className="text-xs text-ink-4">
                      {(() => {
                        const v = tripVehicleDisplay(selectedTrip, selectedDriver);
                        return tripVehicleLine(v, ["plate"]);
                      })()}
                    </span>
                  </div>
                </div>
              </div>

              {/* Route + Times */}
              <div className="flex items-center gap-2 px-3 py-2.5 bg-bg rounded-xl mb-4 text-xs text-ink-4 overflow-hidden">
                <div className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" />
                <RouteLocationLabel
                  className="truncate text-ink"
                  locationRaw={selectedTrip.pickupLocationRaw}
                  displayFallback={selectedTrip.pickupAddressText}
                />

                {Array.isArray(selectedTrip.stops) &&
                  selectedTrip.stops.map((s: string, i: number) => (
                    <span key={i} className="flex items-center gap-2 min-w-0">
                      <MoveRight size={11} className="text-ink-4/50 shrink-0" />
                      <div className="w-1.5 h-1.5 rounded-full bg-warning shrink-0" />
                      <span className="truncate text-ink">{s}</span>
                    </span>
                  ))}

                <MoveRight size={11} className="text-ink-4/50 shrink-0" />
                <MapPin size={11} className="text-urgent shrink-0" />
                <RouteLocationLabel
                  className="truncate text-ink"
                  locationRaw={selectedTrip.dropOffLocationRaw}
                  displayFallback={selectedTrip.dropoffAddressText}
                />

                <div className="ml-auto flex items-center gap-4 shrink-0 pl-3 border-l border-line-2">
                  <div className="text-right">
                    <p className="text-ink-4 leading-none mb-0.5">Appt</p>
                    <p className="text-sm font-semibold text-primary leading-none">
                      {orDash(selectedTrip.appointmentTime)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-ink-4 leading-none mb-0.5">Pickup</p>
                    <p className="text-sm font-semibold text-ink leading-none">
                      {orDash(selectedTrip.requestedPickup)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Activity Log */}
              <div className="flex items-center justify-between mb-2.5">
                <p className="text-xs text-ink-4">Activity Log</p>
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-accent" />
                  <span className="text-xs text-accent">Live</span>
                </div>
              </div>

              <div className="relative pl-4 space-y-2.5">
                <div className="absolute left-[5px] top-1 bottom-1 border-l border-dashed border-line-2" />
                {activityRows.length === 0 ? (
                  <p className="text-xs text-ink-4">
                    {activityError ? "Could not load activity" : "No activity yet"}
                  </p>
                ) : (
                  activityRows.map((log, i) => (
                    <div key={log.id} className="relative flex items-center gap-3">
                      <div
                        className={`absolute -left-[17px] w-2.5 h-2.5 rounded-full border-2 border-white z-10 ${
                          i === activityRows.length - 1
                            ? "bg-primary ring-2 ring-primary/20"
                            : "bg-accent"
                        }`}
                      />
                      <span className="text-xs flex-1 text-ink">{log.event}</span>
                      <span className="text-xs text-primary">{log.time}</span>
                    </div>
                  ))
                )}
              </div>
            </Card>
          )}
        </div>
      </div>

      {/* Focus Mode / Full Detail View Overlay */}
      {isFullView && (
        <TripFocusMode
          selectedTrip={selectedTrip}
          selectedDriver={selectedDriver}
          setIsFullView={setIsFullView}
          activityRows={activityRows}
          locationLabel={
            selectedTrip ? driverLocationState(selectedTrip.driverId, liveDrivers).label : undefined
          }
        />
      )}
    </div>
  );
};

export default LiveTrips;
