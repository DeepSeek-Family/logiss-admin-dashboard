import { AlertTriangle, ArrowRight, Clock, MapPin, MapPinned, UserRound } from "lucide-react";
import { Avatar, Badge, Card, TripStatusBadge } from "@/shared/components/ui";
import { formatWallClock, formatTripId, formatUsDate } from "@/utils/helpers";
import type { TripHistoryDriver, TripHistoryRecord, TripUpdateHandler } from "../types";
import { parseClockTimeToMinutes } from "../utils/dateTime";
import { canAssignInSchedule, countLabel, isClosedTrip, routeStopText } from "../utils/schedule";
import { mobilityLabel } from "@/features/bookings/utils/helpers";
import { ScheduleDriverSelect } from "./ScheduleDriverSelect";

interface ScheduleAgendaProps {
  trips: TripHistoryRecord[];
  drivers: TripHistoryDriver[];
  conflictIds: Set<string>;
  onTripClick?: (id: string) => void;
  /** Assign / reassign in the row; without it the driver is only shown. */
  updateTrip?: TripUpdateHandler;
  selectedIds?: string[];
  onToggleSelect?: (id: string) => void;
  /** Trip shown on the map beside the list. */
  mapTripId?: string | null;
  /** One column per trip: used when the map takes part of the width. */
  stacked?: boolean;
  onShowOnMap?: (id: string) => void;
}

const getTripMinute = (trip: TripHistoryRecord): number => {
  const timeValue = (trip as any).requestedPickup || (trip as any).pickupTime;
  const parsed = timeValue ? parseClockTimeToMinutes(String(timeValue)) : null;
  if (parsed != null) return parsed;
  const date = new Date((trip as any).scheduledTime);
  return Number.isNaN(date.getTime()) ? 0 : date.getHours() * 60 + date.getMinutes();
};

const hourLabel = (hour: number): string => {
  const normalized = hour % 24;
  const display = normalized % 12 || 12;
  return `${display}:00 ${normalized >= 12 ? "PM" : "AM"}`;
};

const ScheduleAgenda = ({
  trips,
  drivers,
  conflictIds,
  onTripClick,
  updateTrip,
  selectedIds = [],
  onToggleSelect,
  mapTripId,
  onShowOnMap,
  stacked = false,
}: ScheduleAgendaProps) => {
  const driverById = new Map((drivers || []).map((driver) => [String(driver.id), driver]));
  const dayOf = (trip: TripHistoryRecord) => String((trip as any).serviceDate || "");
  const sortedTrips = [...(trips || [])].sort(
    (a, b) => dayOf(a).localeCompare(dayOf(b)) || getTripMinute(a) - getTripMinute(b),
  );
  const manyDays = new Set(sortedTrips.map(dayOf)).size > 1;
  const groups = sortedTrips.reduce<Map<string, TripHistoryRecord[]>>((result, trip) => {
    const key = `${dayOf(trip)}|${Math.floor(getTripMinute(trip) / 60)}`;
    const group = result.get(key) || [];
    group.push(trip);
    result.set(key, group);
    return result;
  }, new Map());

  return (
    <Card className="overflow-hidden p-0">
      <div className={`grid grid-cols-[minmax(0,1fr)_190px_150px] gap-3 border-b border-line-2 bg-bg/70 px-4 py-2.5 ${stacked ? "hidden" : "max-xl:hidden"}`}>
        <span className="type-th">Pickup, rider and route</span>
        <span className="type-th">Driver</span>
        <span className="type-th text-right">Status</span>
      </div>

      <div className="divide-y divide-line-2">
        {Array.from(groups.entries()).map(([key, hourTrips]) => {
          const [day, hour] = key.split("|");
          const conflictsInHour = hourTrips.filter((trip) => conflictIds.has(trip.id)).length;
          return (
            <section key={key} aria-labelledby={`schedule-hour-${day}-${hour}`}>
              <div className="flex items-center gap-2 border-b border-line-2 bg-bg/50 px-4 py-2">
                <Clock size={13} className="text-primary" />
                <h3 id={`schedule-hour-${day}-${hour}`} className="text-xs font-semibold text-ink">
                  {manyDays ? `${formatUsDate(day)}, ` : ""}
                  {hourLabel(Number(hour))}
                </h3>
                <Badge variant="neutral">{countLabel(hourTrips.length, "booking")}</Badge>
                {hourTrips.length >= 10 ? <Badge variant="warning">High volume</Badge> : null}
                {conflictsInHour > 0 ? (
                  <span className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-urgent">
                    <AlertTriangle size={12} /> {countLabel(conflictsInHour, "trip")} overlapping
                  </span>
                ) : null}
              </div>

              <div className="divide-y divide-line-2/70">
                {hourTrips.map((trip) => {
                  const driver = trip.driverId ? driverById.get(String(trip.driverId)) : undefined;
                  const conflict = conflictIds.has(trip.id);
                  const pickupTime =
                    (trip as any).requestedPickup ||
                    (trip as any).pickupTime ||
                    formatWallClock((trip as any).scheduledTime);

                  return (
                    <div
                      key={trip.id}
                      className={`grid w-full grid-cols-1 gap-3 px-4 py-3 ${stacked ? "" : "xl:grid-cols-[minmax(0,1fr)_190px_150px] xl:items-center"} ${mapTripId === trip.id ? "bg-primary-tint/40" : conflict ? "bg-urgent-light/20" : "bg-white"}`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        {onToggleSelect && (
                          <input
                            type="checkbox"
                            aria-label={`Select ${formatTripId(trip.id)}`}
                            checked={selectedIds.includes(trip.id)}
                            disabled={!canAssignInSchedule(trip)}
                            onChange={() => onToggleSelect(trip.id)}
                            className="h-4 w-4 shrink-0 rounded border-line text-primary disabled:opacity-30"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() => onTripClick?.(trip.id)}
                          className={`grid min-w-0 flex-1 grid-cols-1 gap-2 rounded-lg text-left transition-colors hover:bg-primary-tint/30 ${stacked ? "" : "xl:grid-cols-[84px_minmax(110px,0.8fr)_minmax(0,1.4fr)] xl:items-center"}`}
                        >
                          <div className={`flex items-center justify-between ${stacked ? "" : "xl:block"}`}>
                            <span className="text-sm font-semibold tabular-nums text-ink">
                              {pickupTime}
                            </span>
                            <span className={`font-mono text-xs text-ink-4 ${stacked ? "" : "xl:mt-1 xl:block"}`}>
                              {formatTripId(trip.id)}
                            </span>
                          </div>

                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar initials={(trip as any).rider?.initials || "?"} size="xs" />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-ink">
                                {(trip as any).rider?.name || "Unknown rider"}
                              </p>
                              <p className="truncate text-xs text-ink-4">
                                {mobilityLabel((trip as any).mobility)}
                              </p>
                            </div>
                          </div>

                          <div className="flex min-w-0 items-center gap-2 text-xs text-ink-3">
                            <span className="line-clamp-2 min-w-0 break-words">
                              {routeStopText(trip, "pickup") || "Pickup unavailable"}
                            </span>
                            <ArrowRight size={12} className="shrink-0 text-ink-4" />
                            <MapPin size={12} className="shrink-0 text-urgent" />
                            <span className="line-clamp-2 min-w-0 break-words">
                              {routeStopText(trip, "dropoff") || "Drop-off unavailable"}
                            </span>
                          </div>
                        </button>
                      </div>

                      <div className="flex min-w-0 items-center gap-2">
                        <UserRound size={13} className="shrink-0 text-ink-4" />
                        {updateTrip && !isClosedTrip(trip) ? (
                          <ScheduleDriverSelect
                            trip={trip}
                            drivers={drivers}
                            allTrips={trips}
                            updateTrip={updateTrip}
                          />
                        ) : driver ? (
                          <span className="truncate text-xs font-medium text-ink">
                            {driver.name}
                          </span>
                        ) : isClosedTrip(trip) ? (
                          // A closed trip is not waiting for a driver (QA round 5 #5).
                          <span className="text-xs text-ink-4">—</span>
                        ) : (
                          <Badge variant="warning">Unassigned</Badge>
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 xl:justify-end">
                        {conflict ? (
                          <AlertTriangle size={14} className="shrink-0 text-urgent" />
                        ) : null}
                        <TripStatusBadge status={(trip as any).status} />
                        {onShowOnMap && (
                          <button
                            type="button"
                            onClick={() => onShowOnMap(trip.id)}
                            aria-label={`Show ${formatTripId(trip.id)} on the map`}
                            title="Show on map"
                            className="shrink-0 rounded-lg border border-line-2 p-1.5 text-ink-4 hover:text-primary"
                          >
                            <MapPinned size={13} />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}
      </div>
    </Card>
  );
};

export default ScheduleAgenda;
