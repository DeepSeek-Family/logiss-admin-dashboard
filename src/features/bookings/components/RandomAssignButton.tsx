import { useState } from "react";
import { Loader2, Shuffle } from "lucide-react";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import { ConfirmationModal } from "@/shared/components/ui";
import {
  useBulkAssignDriversMutation,
  useGetAllAssignedBookingsQuery,
} from "@/redux/api/bookingApi";
import { apiErrorMessage } from "../utils/helpers";

type Props = {
  /** Same county filter the list uses ("all" = no filter). */
  countyFilter?: string;
  /** When rows are selected, only those are assigned. */
  selectedTrips?: string[];
  onAssigned?: () => void;
  className?: string;
};

/**
 * "Ready to Assign" toolbar button: the server worker shuffles the on-duty
 * drivers and hands them unassigned bookings one at a time; each driver gets a push.
 */
export const RandomAssignButton = ({
  countyFilter,
  selectedTrips = [],
  onAssigned,
  className = "",
}: Props) => {
  const countyId = countyFilter && countyFilter !== "all" ? countyFilter : undefined;
  const { data: unassignedResponse } = useGetAllAssignedBookingsQuery({
    page: 1,
    limit: 1,
    unassign: true,
    // Same trips the server would assign: today and tomorrow only.
    autoAssign: true,
    ...(countyId ? { countyId } : {}),
  });
  const unassignedCount = unassignedResponse?.pagination?.total ?? 0;

  const [bulkAssign, { isLoading }] = useBulkAssignDriversMutation();
  const [open, setOpen] = useState(false);

  const useSelection = selectedTrips.length > 0;
  const targetCount = useSelection ? selectedTrips.length : unassignedCount;

  const run = async () => {
    try {
      const body = useSelection
        ? { bookingIds: selectedTrips }
        : countyId
          ? { countyId }
          : {};
      const res = await bulkAssign(body).unwrap();
      const r = res.data;
      const skipped = Array.isArray(r?.skipped) ? r.skipped.length : 0;
      actionToast({
        key: "random-assign",
        ok: true,
        title: `${r?.assigned ?? 0} booking(s) assigned to ${r?.totalDrivers ?? 0} active driver(s)`,
        warnings: [
          skipped
            ? `${skipped} booking(s) skipped: already taken, or no free driver with a fitting vehicle`
            : null,
          ...responseWarnings(res),
        ],
      });
      onAssigned?.();
    } catch (e: any) {
      actionToast({ key: "random-assign", ok: false, title: apiErrorMessage(e, "Random assign failed") });
    } finally {
      setOpen(false);
    }
  };

  return (
    <>
      <button
        type="button"
        disabled={isLoading || targetCount === 0}
        onClick={() => setOpen(true)}
        title="Spread unassigned bookings across on-duty drivers who have a vehicle and no trip within an hour"
        className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-semibold bg-primary text-white shadow-sm hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:pointer-events-none ${className}`}
      >
        {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Shuffle size={14} />}
        {isLoading
          ? "Assigning…"
          : useSelection
            ? `Auto-Assign ${selectedTrips.length} Selected to Active Drivers`
            : `Auto-Assign ${unassignedCount} Unassigned to Active Drivers`}
      </button>

      <ConfirmationModal
        isOpen={open}
        title="Auto-Assign Bookings to Active Drivers"
        message={
          useSelection
            ? `Assign the ${selectedTrips.length} selected booking(s) to on-duty drivers, in random order? Only drivers with an active vehicle and no trip within an hour are used; bookings that already have a driver, or that nobody can take, are skipped. Wheelchair and stretcher riders only go to a matching vehicle. Each driver gets a push notification.`
            : `Assign all ${unassignedCount} unassigned booking(s) to on-duty drivers, in random order? Only drivers with an active vehicle and no trip within an hour are used; bookings nobody can take are skipped. Wheelchair and stretcher riders only go to a matching vehicle. Each driver gets a push notification.`
        }
        confirmText="Assign"
        variant="primary"
        isLoading={isLoading}
        onConfirm={run}
        onClose={() => !isLoading && setOpen(false)}
      />
    </>
  );
};
