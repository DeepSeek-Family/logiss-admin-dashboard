import { useState } from "react";
import { Loader2, Shuffle } from "lucide-react";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import {
  useBulkAssignDriversMutation,
  useGetAllAssignedBookingsQuery,
  type IBulkAssignBody,
} from "@/redux/api/bookingApi";
import { apiErrorMessage } from "../utils/helpers";
import { AutoAssignPreview } from "./AutoAssignPreview";

type Props = {
  /** Same county filter the list uses ("all" = no filter). */
  countyFilter?: string;
  /** When rows are selected, only those are assigned. */
  selectedTrips?: string[];
  onAssigned?: () => void;
  className?: string;
};

/**
 * "Ready to Assign" toolbar button: shows which driver the server suggests for
 * each unassigned booking and why, then assigns exactly those.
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

  const request: IBulkAssignBody = useSelection
    ? { bookingIds: selectedTrips }
    : countyId
      ? { countyId }
      : {};

  const run = async (shown: NonNullable<IBulkAssignBody["shown"]>) => {
    try {
      const res = await bulkAssign({ ...request, shown }).unwrap();
      const r = res.data;
      const skipped = Array.isArray(r?.skipped) ? r.skipped.length : 0;
      actionToast({
        key: "random-assign",
        ok: true,
        title: `${r?.assigned ?? 0} booking(s) assigned to ${r?.totalDrivers ?? 0} active driver(s)`,
        warnings: [
          skipped
            ? `${skipped} booking(s) skipped: already taken, changed since the preview, or no free driver with a fitting vehicle`
            : null,
          ...responseWarnings(res),
        ],
      });
      onAssigned?.();
    } catch (e: any) {
      actionToast({
        key: "random-assign",
        ok: false,
        title: apiErrorMessage(e, "Auto-Assign failed"),
      });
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
        title={
          targetCount === 0
            ? "No unassigned trips for today or tomorrow. Later trips are assigned by hand."
            : "Suggest the closest suitable on-duty driver for each unassigned trip of today and tomorrow"
        }
        className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-semibold bg-primary text-white shadow-sm hover:bg-primary-dark transition-colors disabled:opacity-50 disabled:pointer-events-none ${className}`}
      >
        {isLoading ? <Loader2 size={14} className="animate-spin" /> : <Shuffle size={14} />}
        {isLoading
          ? "Assigning…"
          : useSelection
            ? `Auto-Assign ${selectedTrips.length} Selected to Active Drivers`
            : `Auto-Assign ${unassignedCount} Unassigned (Today & Tomorrow)`}
      </button>

      {open && (
        <AutoAssignPreview
          request={request}
          isSaving={isLoading}
          onConfirm={run}
          onClose={() => !isLoading && setOpen(false)}
        />
      )}
    </>
  );
};
