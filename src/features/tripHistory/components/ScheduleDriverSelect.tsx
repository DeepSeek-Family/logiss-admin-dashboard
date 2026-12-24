import {
  DriverAssignSelect,
  WILL_CALL_BEFORE_DRIVER_TOOLTIP,
} from "@/features/bookings/components/DriverAssignSelect";
import { driverAssignPatch, isAwaitingApproval } from "@/features/bookings/utils/helpers";
import type { TripHistoryDriver, TripHistoryRecord, TripUpdateHandler } from "../types";

/** The Bookings driver picker (best match first, conflicts named) on the Scheduled page. */
export const ScheduleDriverSelect = ({
  trip,
  drivers,
  allTrips,
  updateTrip,
}: {
  trip: TripHistoryRecord;
  drivers: TripHistoryDriver[];
  allTrips: TripHistoryRecord[];
  updateTrip: TripUpdateHandler;
}) => {
  const willCall = Boolean((trip as any).awaitingWillCall);
  return (
    <DriverAssignSelect
      trip={trip}
      drivers={drivers}
      allTrips={allTrips}
      disabled={willCall || isAwaitingApproval(trip)}
      {...(willCall ? { disabledTitle: WILL_CALL_BEFORE_DRIVER_TOOLTIP } : {})}
      onAssign={(driverId, clientWarnings) =>
        void updateTrip(
          trip.id,
          driverAssignPatch(driverId, (trip as any).rawStatus),
          undefined,
          clientWarnings,
        )
      }
      className="w-full min-w-0 rounded-lg border border-line-2 bg-white px-2.5 py-1.5 text-xs font-medium text-ink outline-none focus:border-primary"
    />
  );
};
