import { useMemo, useState, useCallback, useEffect } from "react";
import { useSearchParams, useLocation } from "react-router-dom";
import { Download, Loader2, Map as MapIcon } from "lucide-react";
import { Card, Button, ConfirmationModal } from "@/shared/components/ui";
import { parseExportErrorMessage, type FileExportType } from "@/utils/fileExportDownload";
import type { FetchBaseQueryError } from "@reduxjs/toolkit/query";
import { useFleet } from "@/hooks/useFleet";
import { toast } from "react-hot-toast";
import { editOutcome } from "@/features/bookings/utils/unsavedFields";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import { ListLoadError } from "@/shared/components/ui/ListLoadError";
import { useAssignCheck } from "@/redux/api/useAssignCheck";
import {
  ASSIGN_CHECK_FAILED,
  ASSIGN_REASON_LABEL,
  assignReasonConfirm,
  bulkAssignCheck,
  isAssignReasonRefusal,
  mergeAssignWarnings,
  withAssignReason,
  type AssignCheck,
} from "../bookings/utils/assignWarnings";
import {
  requiredFieldError,
  pickupOrderError,
  statusChangeConfirm,
  tripActionTitle,
  tripErrorTitle,
  driverAssignConfirm,
  driverClearedByPendingReview,
  withStatusReason,
} from "../bookings/utils/tripActions";
import {
  useGetAllTripHistoryQuery,
  useExportTripHistoryMutation,
  useUpdateBookingMutation,
  useScheduleBookingQuery,
  useGetScheduleOnboardingQuery,
  type IGetBookingsQueryParams,
} from "@/redux/api/bookingApi";
import { useGetDriversQuery } from "@/redux/api/driversApi";
import { mapApiDriver } from "@/features/drivers/utils/helpers";
import { formatTripId } from "@/utils/helpers";
import {
  mapApiBooking,
  mapPatchToApiPayload,
  isAwaitingApproval,
  apiErrorMessage,
  tripRef,
  assignFilterToUnassignQuery,
  cancelDialogPatch,
  driverAssignPatch,
  type DriverAssignmentFilter,
} from "@/features/bookings/utils/helpers";
import { CancelTripModal } from "@/features/reports";
import { needsCancelDialog } from "./utils/tripPanel";

import {
  StatusUpdateModal,
  TripDetailsModal,
  TripArchiveTab,
  ScheduleTab,
  TripHistoryMap,
  ServiceDateFilter,
  TripHistoryRangeFilters,
  TripHistoryExportModal,
} from "@/features/tripHistory";
import { env } from "@/config/env";
import {
  businessTodayDate,
  estimateTripDurationMinutes,
  formatLocalDateKey,
  isInvalidDateRange,
} from "./utils/dateTime";
import { findScheduleConflicts } from "./utils/schedule";

const DATE_RANGE_ERROR = "End date must be on or after start date";

const TripHistory = ({ role }: { role?: string | null }) => {
  const [searchParams] = useSearchParams();
  const [scheduleQueryParams, setScheduleQueryParams] = useState<IGetBookingsQueryParams>({
    // Business day, not the browser's (QA 23 Dec 2026 P2a).
    serviceDate: formatLocalDateKey(businessTodayDate()),
  });

  const handleScheduleFilterChange = useCallback((params: IGetBookingsQueryParams) => {
    setScheduleQueryParams((prev) => {
      if (
        prev.serviceDate === params.serviceDate &&
        prev.bookingStatus === params.bookingStatus &&
        prev.unassign === params.unassign &&
        prev.startDate === params.startDate &&
        prev.endDate === params.endDate
      ) {
        return prev;
      }
      return params;
    });
  }, []);

  const [historySearch, setHistorySearch] = useState(
    () => searchParams.get("searchTerm") || searchParams.get("search") || "",
  );
  const [driverFilter, setDriverFilter] = useState("all");
  /** County filter shared by the header and the table filter bar ("all" = no filter). */
  const [countyFilter, setCountyFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState<DriverAssignmentFilter>("");
  const [serviceDate, setServiceDate] = useState("");
  const [historyStartDate, setHistoryStartDate] = useState("");
  const [historyEndDate, setHistoryEndDate] = useState("");
  const [historyPage, setHistoryPage] = useState(1);
  const [historyItemsPerPage, setHistoryItemsPerPage] = useState(10);

  const dateRangeError = isInvalidDateRange(historyStartDate, historyEndDate)
    ? DATE_RANGE_ERROR
    : null;

  useEffect(() => {
    setHistoryPage(1);
  }, [
    historySearch,
    serviceDate,
    driverFilter,
    countyFilter,
    assignFilter,
    historyStartDate,
    historyEndDate,
  ]);

  const historyQueryParams = useMemo(() => {
    const params: IGetBookingsQueryParams = {
      page: historyPage,
      limit: historyItemsPerPage,
    };
    const searchTerm = historySearch.trim();
    if (searchTerm) params.searchTerm = searchTerm;
    if (serviceDate) params.serviceDate = serviceDate;
    if (driverFilter !== "all") params.driverId = driverFilter;
    if (countyFilter !== "all") params.countyId = countyFilter;
    if (historyStartDate) params.startDate = historyStartDate;
    if (historyEndDate) params.endDate = historyEndDate;
    const unassign = assignFilterToUnassignQuery(assignFilter);
    if (unassign !== undefined) params.unassign = unassign;
    return params;
  }, [
    historySearch,
    serviceDate,
    driverFilter,
    countyFilter,
    assignFilter,
    historyStartDate,
    historyEndDate,
    historyPage,
    historyItemsPerPage,
  ]);

  const {
    data: historyResponse,
    isLoading: historyLoading,
    isFetching: historyFetching,
    isError: historyError,
    refetch: refetchHistory,
  } = useGetAllTripHistoryQuery(historyQueryParams, {
    skip: Boolean(dateRangeError),
    refetchOnMountOrArgChange: true,
  });
  // The API pages 10 by default; the day board needs the whole day (server max 200).
  // `currentData`, not `data`: `data` keeps the previous day's trips until the
  // new day arrives, and they were shown under the new date.
  const {
    currentData: scheduleResponse,
    isFetching: scheduleFetching,
    isError: scheduleError,
    refetch: refetchSchedule,
  } = useScheduleBookingQuery(
    { ...scheduleQueryParams, limit: 200 },
    {
      refetchOnMountOrArgChange: true,
    },
  );
  const { data: onboardingResponse } = useGetScheduleOnboardingQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  // Without params the API returns only page 1 (10 drivers); load up to the max page size.
  const { data: apiDriversResponse } = useGetDriversQuery(
    { page: 1, limit: 200 },
    { refetchOnMountOrArgChange: true },
  );

  const [updateBookingMutation] = useUpdateBookingMutation();
  const assignCheck = useAssignCheck();
  const [exportTripHistory] = useExportTripHistoryMutation();
  const [exportingType, setExportingType] = useState<FileExportType | null>(null);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);

  const handleExport = async (
    type: FileExportType,
    fields: string[],
    countyReport = false,
  ): Promise<boolean> => {
    if (dateRangeError) {
      toast.error(dateRangeError);
      return false;
    }
    if ((fields.length === 0 && !countyReport) || exportingType) return false;
    setExportingType(type);
    try {
      await exportTripHistory({
        ...historyQueryParams,
        type,
        fields,
        ...(countyReport ? { countyReport } : {}),
        ...(selectedIds.length ? { bookingIds: selectedIds } : {}),
      }).unwrap();
      toast.success(`Trip history ${type.toUpperCase()} download started`);
      return true;
    } catch (e: unknown) {
      const err = e as FetchBaseQueryError;
      if (err && typeof err === "object" && "status" in err) {
        toast.error(await parseExportErrorMessage(err));
      } else {
        toast.error(apiErrorMessage(e, "Failed to export trip history"));
      }
      return false;
    } finally {
      setExportingType(null);
    }
  };
  const { vehicles, loading: fleetLoading } = useFleet();

  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    isOpen: boolean;
    title: string;
    message: string;
    confirmText?: string;
    variant?: "primary" | "urgent" | "accent" | "warning";
    isLoading?: boolean;
    reasonLabel?: string;
    reasonRequired?: boolean;
    onConfirm: (reason?: string) => void | Promise<void>;
  }>({
    isOpen: false,
    title: "",
    message: "",
    onConfirm: () => {},
  });

  const openConfirm = (params: {
    title: string;
    message: string;
    confirmText?: string;
    variant?: "primary" | "urgent" | "accent" | "warning";
    reasonLabel?: string;
    reasonRequired?: boolean;
    onConfirm: (reason?: string) => void | Promise<void>;
  }) => {
    setConfirmModal({
      isOpen: true,
      title: params.title,
      message: params.message,
      confirmText: params.confirmText || "Confirm",
      variant: params.variant || "primary",
      isLoading: false,
      reasonLabel: params.reasonLabel,
      reasonRequired: params.reasonRequired,
      onConfirm: async (reason?: string) => {
        setConfirmModal((prev) => ({ ...prev, isLoading: true }));
        try {
          await params.onConfirm(reason);
        } finally {
          setConfirmModal((prev) => ({ ...prev, isOpen: false, isLoading: false }));
        }
      },
    });
  };

  const fetchedApiDrivers = useMemo(
    () => (apiDriversResponse?.data || []).map(mapApiDriver),
    [apiDriversResponse],
  );

  const drivers = useMemo(() => {
    const list = [...fetchedApiDrivers];
    const driverMap = new Map<string, any>();

    list.forEach((d) => {
      if (d?.id || d?._id) {
        driverMap.set(String(d.id || d._id), d);
      }
    });

    const bookings = [...(scheduleResponse?.data || []), ...(historyResponse?.data || [])];
    bookings.forEach((b: any) => {
      if (typeof b.driverId === "object" && b.driverId?._id) {
        const id = String(b.driverId._id);
        if (!driverMap.has(id)) {
          const dName =
            [b.driverId.firstName, b.driverId.lastName].filter(Boolean).join(" ") || "Driver";
          const initials =
            `${b.driverId.firstName?.[0] || ""}${b.driverId.lastName?.[0] || ""}`.toUpperCase() ||
            "D";
          driverMap.set(id, {
            id,
            _id: id,
            name: dName,
            initials,
            onDuty: true,
            status: "available",
            profile: b.driverId.profile,
          });
        }
      }
    });

    return Array.from(driverMap.values());
  }, [fetchedApiDrivers, scheduleResponse, historyResponse]);

  const apiTrips = useMemo(
    () => (historyResponse?.data || []).map(mapApiBooking),
    [historyResponse],
  );

  const apiScheduleTrips = useMemo(
    () => (scheduleResponse?.data || []).map(mapApiBooking),
    [scheduleResponse],
  );

  const trips = apiTrips;
  const scheduleTrips = apiScheduleTrips;
  const historyPagination = historyResponse?.pagination;
  const historyTotalPages = historyPagination?.totalPage ?? 1;
  const historyTotalItems = historyPagination?.total ?? trips.length;
  const loading = historyLoading && trips.length === 0;

  /** A trip on this page: the history list, else the Scheduled list. */
  const findTrip = (id: string | null) =>
    id
      ? [...(trips || []), ...(scheduleTrips || [])].find(
          (t: any) => String(t.id) === String(id) || String(t._id) === String(id),
        )
      : undefined;

  const handleUpdateTrip = async (
    id: string,
    patch: Record<string, any>,
    skipConfirm?: boolean,
    clientWarnings: string[] = [],
  ) => {
    const existingTrip = findTrip(id);
    const driverObj = existingTrip?.driverId as any;
    const existingDriverId = driverObj
      ? typeof driverObj === "object"
        ? driverObj._id || driverObj.id
        : String(driverObj)
      : "";
    const patchDriverId = patch.driverId !== undefined ? String(patch.driverId || "") : undefined;
    const isDriverAssign =
      patchDriverId !== undefined && patchDriverId !== String(existingDriverId || "");

    const existingStatus = existingTrip?.status || existingTrip?.rawStatus || "";
    const patchStatus = patch.status || patch.bookingStatus || patch.isApproved;
    const isStatusUpdate =
      patchStatus !== undefined && String(patchStatus) !== String(existingStatus);

    // Same trip number as everywhere else ("#LOGISS-8680F6"), R3-8.
    const ref = tripRef(existingTrip ?? { id });

    // R3-5: a required field can't be emptied — nothing is sent, one error toast.
    const missing = requiredFieldError(patch);
    if (missing) {
      actionToast({ key: `trip-update:${id}`, ok: false, title: missing });
      return;
    }
    // QA round 8: pickup before the appointment, as on a new booking (inline
    // table edits and closed-trip corrections too).
    const orderError = pickupOrderError(patch, existingTrip);
    if (orderError) {
      actionToast({ key: `trip-update:${id}`, ok: false, title: tripErrorTitle(ref, orderError) });
      return;
    }

    // QA 12/22 round 6 #7: Cancelled from the status dropdown opens the same
    // cancel dialog as Bookings (reason, note, rules, fee); its confirm comes
    // back here with skipConfirm, so there is one toast.
    if (needsCancelDialog(patch, skipConfirm)) {
      setCancelTargetId(String(id));
      return;
    }

    const executeUpdate = async (reason?: string, conflictReason?: string) => {
      const mapped = mapPatchToApiPayload(patch);
      // Closing a trip still waiting for approval is a decline; any other
      // cancel leaves the approval alone (never "rejected").
      if (mapped.bookingStatus === "cancelled" && isAwaitingApproval(existingTrip)) {
        mapped.isApproved = "rejected";
      }
      // The reason typed in the confirm dialog (required for a no-show).
      const payload = withAssignReason(
        isDriverAssign ? mapped : withStatusReason(mapped, reason),
        isDriverAssign ? reason || conflictReason : conflictReason,
      );
      const title = tripActionTitle({
        ref,
        status: payload.bookingStatus ?? (isStatusUpdate ? patch.status : ""),
        declined: payload.isApproved === "rejected",
        driver: isDriverAssign ? (patchDriverId ? "assigned" : "unassigned") : undefined,
        statusChanged: isStatusUpdate,
      });
      try {
        const res = await updateBookingMutation({ id, payload }).unwrap();
        // #8: back to Pending Review takes the driver off: say so in the one toast.
        const driverCleared = driverClearedByPendingReview({
          hadDriver: Boolean(existingDriverId),
          payload,
          response: res,
        });
        // QA round 8 (P0): a requested change that was not saved is named.
        const outcome = editOutcome({
          ref,
          title: driverCleared
            ? tripActionTitle({ ref, driverCleared, status: payload.bookingStatus })
            : title,
          patch,
          payload,
          res,
          warnings: mergeAssignWarnings(clientWarnings, responseWarnings(res)),
        });
        actionToast({ key: `trip-update:${id}`, ok: true, ...outcome });
        refetchHistory();
      } catch (e: any) {
        // A conflict the check did not show (it changed, or could not load).
        if (!(isDriverAssign && reason) && !conflictReason && isAssignReasonRefusal(e)) {
          setTimeout(() =>
            openConfirm({
              ...assignReasonConfirm(`${ref}: ${apiErrorMessage(e)}`, !isDriverAssign),
              onConfirm: (why) => executeUpdate(reason, why),
            }),
          );
          return;
        }
        actionToast({
          key: `trip-update:${id}`,
          ok: false,
          // Names the trip (QA 23 Dec 2026: assign errors had no trip number).
          title: tripErrorTitle(ref, apiErrorMessage(e, "Failed to update trip")),
        });
      }
    };

    if (skipConfirm || (!isDriverAssign && !isStatusUpdate)) {
      await executeUpdate();
      return;
    }

    if (isDriverAssign) {
      const nameOf = (driverId: unknown) =>
        (drivers || []).find((d) => String(d.id) === String(driverId))?.name;
      // The server sees every trip of the driver, this page only its own rows.
      const check: AssignCheck | null = patch.driverId
        ? await assignCheck({ id, driverId: String(patch.driverId) }).catch(() => null)
        : { warnings: [] };
      if (!check) {
        actionToast({
          key: `trip-update:${id}`,
          ok: false,
          title: tripErrorTitle(ref, ASSIGN_CHECK_FAILED),
        });
        return;
      }
      openConfirm({
        ...driverAssignConfirm({
          ref,
          noun: "Trip",
          driverName: patch.driverId ? nameOf(patch.driverId) || "the selected driver" : undefined,
          previousDriverName: existingDriverId
            ? nameOf(existingDriverId) || existingTrip?.driverName
            : undefined,
          warnings: mergeAssignWarnings(clientWarnings, check.warnings),
          needsReason: check.needsReason,
        }),
        onConfirm: (reason) => executeUpdate(reason),
      });
      return;
    }

    if (isStatusUpdate) {
      const statusVal = patch.status || patch.bookingStatus || patch.isApproved;
      // The trip popup's Cancel already asked for a reason: don't ask twice.
      const givenReason = [patch.cancelReason, patch.noShowReason].find(
        (v) => typeof v === "string" && v.trim(),
      ) as string | undefined;
      // R3-3 / R3-9: status shown by its label; a no-show asks for its reason.
      openConfirm({
        ...statusChangeConfirm({
          ref,
          status: statusVal,
          noun: "Trip",
          givenReason,
          removesDriver: Boolean(existingDriverId) && existingTrip?.rawStatus === "assigned",
        }),
        onConfirm: (reason) => executeUpdate(reason ?? givenReason),
      });
      return;
    }
  };

  /** Scheduled page: one driver for the ticked trips, one confirm, one result. */
  const handleBulkAssign = async (
    driverId: string,
    ids: string[],
    clientWarnings: string[],
    onDone: (notAssigned: string[]) => void,
  ) => {
    const driverName =
      drivers.find((d) => String(d.id) === String(driverId))?.name || "the selected driver";
    const label = (id: string) => tripRef(findTrip(id) ?? { id });
    // Clashes with the driver's saved trips (server) and among the ticked ones.
    const checked = await bulkAssignCheck({
      trips: ids.map((id) => ({
        id,
        label: label(id),
        scheduledTime: findTrip(id)?.scheduledTime,
      })),
      clientWarnings,
      check: (id) => assignCheck({ id, driverId }),
    }).catch(() => null);
    if (!checked) {
      actionToast({ key: "bulk-assign", ok: false, title: ASSIGN_CHECK_FAILED });
      return;
    }
    const { warnings, needsReason } = checked;
    const question = `Assign ${driverName} to ${ids.length} selected ${ids.length === 1 ? "trip" : "trips"}?`;
    openConfirm({
      title: "Assign Driver",
      message: warnings.length ? `${question} Check first: ${warnings.join(" ")}` : question,
      confirmText: warnings.length ? "Assign Anyway" : "Assign Driver",
      variant: warnings.length ? "warning" : "primary",
      ...(needsReason ? { reasonLabel: ASSIGN_REASON_LABEL, reasonRequired: true } : {}),
      onConfirm: async (reason) => {
        const results = await Promise.allSettled(
          ids.map((id) =>
            updateBookingMutation({
              id,
              payload: withAssignReason(mapPatchToApiPayload(driverAssignPatch(driverId)), reason),
            }).unwrap(),
          ),
        );
        const done = results.filter((r) => r.status === "fulfilled").length;
        actionToast({
          key: "bulk-assign",
          ok: done > 0,
          title: done
            ? `${driverName} assigned to ${done} ${done === 1 ? "trip" : "trips"}`
            : "Failed to assign driver",
          warnings: results.flatMap((r, i) =>
            r.status === "rejected"
              ? [`${label(ids[i])}: ${apiErrorMessage(r.reason, "not assigned")}`]
              : responseWarnings(r.value).map((w) => `${label(ids[i])}: ${w}`),
          ),
        });
        onDone(ids.filter((_, i) => results[i].status === "rejected"));
        refetchHistory();
      },
    });
  };

  const location = useLocation();
  const activeTab = location.pathname.includes("/schedule")
    ? "schedule"
    : searchParams.get("tab") || "trips";

  const [selectedTripId, setSelectedTripId] = useState<string | null>(null);
  const [mapTripId, setMapTripId] = useState<string | null>(null);
  const [showMap, setShowMap] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [editingCell, setEditingCell] = useState<any>(null);

  /** What the export is limited to (same params as the list). */
  const exportFilters = [
    historySearch.trim() && `search "${historySearch.trim()}"`,
    serviceDate && `service date ${serviceDate}`,
    historyStartDate && `from ${historyStartDate}`,
    historyEndDate && `to ${historyEndDate}`,
    driverFilter !== "all" && "one driver",
    countyFilter !== "all" && "one funding source",
    (assignFilter === "assigned" || assignFilter === "unassigned") && `${assignFilter} only`,
  ].filter((f): f is string => Boolean(f));

  const openExportModal = () => {
    if (dateRangeError) {
      toast.error(dateRangeError);
      return;
    }
    setIsExportModalOpen(true);
  };

  const selectedTrip = findTrip(selectedTripId);

  if (loading && (trips.length === 0 || drivers.length === 0)) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
          <p className="text-sm text-ink-4">Loading trip records...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6   duration-500">
      {editingCell && (
        <StatusUpdateModal
          item={editingCell.item}
          date={editingCell.date}
          onClose={() => setEditingCell(null)}
        />
      )}

      {cancelTargetId && (
        <CancelTripModal
          bookingId={cancelTargetId}
          tripLabel={tripRef(findTrip(cancelTargetId) ?? { id: cancelTargetId })}
          onClose={() => setCancelTargetId(null)}
          onSeriesCancelled={() => {
            setSelectedTripId(null);
            void refetchHistory();
          }}
          onConfirm={(reason, note) => {
            const id = cancelTargetId;
            setCancelTargetId(null);
            void handleUpdateTrip(id, cancelDialogPatch(reason, note), true);
          }}
        />
      )}

      {selectedTrip && (
        <TripDetailsModal
          key={selectedTrip.id}
          trip={selectedTrip}
          drivers={drivers}
          allTrips={[...scheduleTrips, ...trips]}
          onClose={() => setSelectedTripId(null)}
          readOnly={false}
          onUpdate={handleUpdateTrip}
        />
      )}

      {/* Header: title + actions */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {activeTab === "trips" ? (
          <div>
            <h1 className="type-page-title">Trip History</h1>
            <p className="text-sm text-ink-4 mt-0.5">Completed, cancelled and past trip records</p>
          </div>
        ) : (
          <div>
            <h1 className="type-page-title">Scheduled</h1>
            <p className="text-sm text-ink-4 mt-0.5">
              Plan the day — driver assignments, timelines, and conflicts
            </p>
          </div>
        )}

        {activeTab === "trips" && (
          // QA 12/22 round 5 #15: was `shrink-0`, so at ~1294px the toolbar
          // kept its full width and the whole page scrolled sideways. Now it
          // may shrink and its controls wrap onto a second line.
          <div className="flex items-center gap-2 flex-wrap min-w-0 lg:justify-end">
            <TripHistoryRangeFilters
              startDate={historyStartDate}
              endDate={historyEndDate}
              countyId={countyFilter === "all" ? "" : countyFilter}
              onStartDateChange={setHistoryStartDate}
              onEndDateChange={setHistoryEndDate}
              onCountyIdChange={(value) => setCountyFilter(value || "all")}
              dateRangeError={dateRangeError}
            />

            {/* Date moves up here only when the map is shown (filter bar gets narrow) */}
            {showMap && <ServiceDateFilter value={serviceDate} onChange={setServiceDate} />}

            <button
              onClick={() => setShowMap((v) => !v)}
              title={showMap ? "Hide trip map" : "Show trip map"}
              className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-semibold border transition-colors ${
                showMap
                  ? "bg-primary text-white border-primary shadow-md"
                  : "bg-white text-ink-3 border-line hover:text-ink hover:bg-bg"
              }`}
            >
              <MapIcon size={15} />
              {showMap ? "Hide Map" : "Show Map"}
            </button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              icon={Download}
              onClick={openExportModal}
              disabled={Boolean(exportingType)}
              className="h-9 border-line text-ink-3 shadow-sm hover:bg-bg hover:text-ink"
            >
              Export
            </Button>
          </div>
        )}
      </div>

      {/* ────────────────── TRIP HISTORY TAB VIEW ────────────────── */}
      {activeTab === "trips" && historyError && !historyFetching && (
        <ListLoadError onRetry={() => void refetchHistory()} />
      )}
      {activeTab === "trips" && (
        <div className="flex flex-col xl:flex-row gap-5 items-start">
          <div className="flex-1 min-w-0 w-full">
            <TripArchiveTab
              trips={trips}
              drivers={drivers}
              selectedIds={selectedIds}
              setSelectedIds={setSelectedIds}
              onOpenDetails={setSelectedTripId}
              onRowSelect={setMapTripId}
              selectedMapId={mapTripId}
              search={historySearch}
              setSearch={setHistorySearch}
              driverFilter={driverFilter}
              setDriverFilter={setDriverFilter}
              countyFilter={countyFilter}
              setCountyFilter={setCountyFilter}
              assignFilter={assignFilter}
              setAssignFilter={setAssignFilter}
              serviceDate={serviceDate}
              setServiceDate={setServiceDate}
              isFetching={historyFetching}
              inlineDateFilter={!showMap}
              currentPage={historyPage}
              onPageChange={setHistoryPage}
              itemsPerPage={historyItemsPerPage}
              onItemsPerPageChange={(size) => {
                setHistoryItemsPerPage(size);
                setHistoryPage(1);
              }}
              totalPages={Math.max(1, historyTotalPages)}
              totalItems={historyTotalItems}
              onExportSelected={openExportModal}
              updateTrip={handleUpdateTrip}
            />
          </div>
          {showMap && (
            <TripHistoryMap
              trips={trips}
              drivers={drivers}
              selectedId={mapTripId}
              onSelect={setMapTripId}
              onOpenDetails={setSelectedTripId}
              onClose={() => setShowMap(false)}
            />
          )}
        </div>
      )}

      {/* ────────────────── DAILY SCHEDULE TAB VIEW ────────────────── */}
      {activeTab === "schedule" && (
        <ScheduleTab
          drivers={drivers}
          trips={scheduleTrips}
          onTripClick={setSelectedTripId}
          updateTrip={handleUpdateTrip}
          onboardingData={onboardingResponse?.data}
          listTotal={scheduleResponse?.pagination?.total}
          isLoading={scheduleFetching && !scheduleResponse}
          isError={scheduleError && !scheduleFetching}
          onRetry={() => void refetchSchedule()}
          onFilterChange={handleScheduleFilterChange}
          onBulkAssign={(driverId, ids, w, onDone) =>
            void handleBulkAssign(driverId, ids, w, onDone)
          }
        />
      )}

      <ConfirmationModal
        isOpen={confirmModal.isOpen}
        title={confirmModal.title}
        message={confirmModal.message}
        confirmText={confirmModal.confirmText}
        variant={confirmModal.variant}
        isLoading={confirmModal.isLoading}
        reasonLabel={confirmModal.reasonLabel}
        reasonRequired={confirmModal.reasonRequired}
        onConfirm={confirmModal.onConfirm}
        onClose={() => setConfirmModal((prev) => ({ ...prev, isOpen: false }))}
      />
      <TripHistoryExportModal
        isOpen={isExportModalOpen}
        isExporting={Boolean(exportingType)}
        selectedBookingCount={selectedIds.length}
        exportQuery={{
          ...historyQueryParams,
          ...(selectedIds.length ? { bookingIds: selectedIds } : {}),
        }}
        totalCount={historyTotalItems}
        filters={exportFilters}
        onClose={() => {
          if (!exportingType) setIsExportModalOpen(false);
        }}
        countyId={countyFilter === "all" ? "" : countyFilter}
        onExport={handleExport}
      />
    </div>
  );
};

export default TripHistory;
