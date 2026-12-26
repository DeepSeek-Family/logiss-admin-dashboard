import { useState, useMemo, useRef, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Plus, Loader2, Map as MapIcon } from "lucide-react";
import { Button, ConfirmationModal } from "@/shared/components/ui";
import { ManualTripModal } from "@/components/ManualTripModal";
import { quotePenalty, findFundingPolicy } from "@/hooks/usePricing";
import { CancelTripModal } from "@/features/reports";
import { editOutcome } from "./utils/unsavedFields";
import { actionToast, responseWarnings } from "@/shared/feedback/actionToast";
import {
  BookingDetailsSidebar,
  BookingsList,
  hasTimeConflict,
  isVehicleMatch,
} from "@/features/bookings";
import {
  mapApiBooking,
  mapPatchToApiPayload,
  apiErrorMessage,
  isAwaitingApproval,
  assignFilterToUnassignQuery,
  toApiTime,
  tripRef,
  driverAssignPatch,
  type DriverAssignmentFilter,
} from "@/features/bookings/utils/helpers";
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
} from "@/features/bookings/utils/assignWarnings";
import {
  cancelDialogPayload,
  isNoShowStatus,
  requiredFieldError,
  pickupOrderError,
  statusChangeConfirm,
  tripActionTitle,
  tripErrorTitle,
  driverAssignConfirm,
  driverClearedByPendingReview,
  withStatusReason,
  bookingsNeedDriverList,
} from "@/features/bookings/utils/tripActions";
import { TripHistoryMap, TripDetailsModal } from "@/features/tripHistory";
import { bookingFromByIdResponse } from "@/features/tripHistory/utils/tripPanel";
import {
  useGetAllBookingsQuery,
  useGetAllAssignedBookingsQuery,
  useUpdateBookingMutation,
  useGetBookingByIdQuery,
} from "@/redux/api/bookingApi";
import { useGetDriversQuery } from "@/redux/api/driversApi";
import { mapApiDriver } from "@/features/drivers/utils/helpers";
import { useCanAction } from "@/features/userAccess/useAccessScope";
import type { BookingAction } from "@/features/userAccess/permissions";

const ACTION_DENIED: Record<BookingAction, string> = {
  approve: "Your role can't approve trips.",
  assign: "Your role can't assign drivers.",
  cancel: "Your role can't cancel trips.",
  override: "Your role can't override funding source rules.",
};

const Bookings = ({ role }: { role?: string | null }) => {
  const navigate = useNavigate();
  const canAction = useCanAction();
  /** QA-17: false (with a message) when the role lacks this booking action. */
  const allowed = (action: BookingAction) => {
    if (canAction("/bookings", action)) return true;
    actionToast({ key: `denied:${action}`, ok: false, title: ACTION_DENIED[action] });
    return false;
  };
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get("tab") === "confirmed" ? "confirmed" : "pending";
  const setActiveTab = (tab: string) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.set("tab", tab);
      return next;
    });
  };
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [isAssigning, setIsAssigning] = useState(false);
  const [selectedTrips, setSelectedTrips] = useState<string[]>([]);
  // A selection belongs to one tab (Pending Review vs Ready to Assign).
  useEffect(() => setSelectedTrips([]), [activeTab]);
  const [showManualModal, setShowManualModal] = useState(false);
  const [showCancelModal, setShowCancelModal] = useState(false);
  // Trip cancelled from a list row (no booking open); else the open booking.
  const [cancelTargetId, setCancelTargetId] = useState<string | null>(null);
  const [showBulkCancelModal, setShowBulkCancelModal] = useState(false);
  const [bookingSearch, setBookingSearch] = useState(
    () => searchParams.get("searchTerm") || searchParams.get("search") || "",
  );
  const [countyFilter, setCountyFilter] = useState("all");
  const [assignFilter, setAssignFilter] = useState<DriverAssignmentFilter>("");
  // Only Will Call returns dispatch still has to schedule (QA-10).
  const [willCallOnly, setWillCallOnly] = useState(false);
  const [driverSearch, setDriverSearch] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  const baseListParams = useMemo(() => {
    const params: Record<string, any> = {
      page: currentPage,
      limit: itemsPerPage,
    };
    const searchTerm = bookingSearch.trim();
    if (searchTerm) {
      params.searchTerm = searchTerm;
    }
    if (countyFilter && countyFilter !== "all") {
      params.countyId = countyFilter;
    }
    if (willCallOnly) params.willCall = "pending";
    return params;
  }, [currentPage, itemsPerPage, bookingSearch, countyFilter, willCallOnly]);

  const confirmedListParams = useMemo(() => {
    // QA 25 Dec 2026: approved trips came in the order they were booked, so a
    // Dec 28 trip sat below Jan 8. Soonest service date first.
    const params: Record<string, any> = { ...baseListParams, sort: "serviceDate,-createdAt" };
    const unassign = assignFilterToUnassignQuery(assignFilter);
    if (unassign !== undefined) {
      params.unassign = unassign;
    }
    return params;
  }, [baseListParams, assignFilter]);

  /** Inactive tab: pagination total only (`limit=1`), not the full list. */
  const tabBadgeCountParams = useMemo(() => ({ page: 1, limit: 1 }), []);

  const pendingQueryParams = activeTab === "pending" ? baseListParams : tabBadgeCountParams;

  const confirmedQueryParams =
    activeTab === "confirmed" ? confirmedListParams : tabBadgeCountParams;

  const {
    data: pendingResponse,
    isLoading: pendingLoading,
    isFetching: pendingFetching,
    isError: pendingError,
    refetch: refetchPendingBookings,
  } = useGetAllBookingsQuery(pendingQueryParams);

  const {
    data: assignedResponse,
    isLoading: assignedLoading,
    isFetching: assignedFetching,
    isError: assignedError,
    refetch: refetchAssignedBookings,
  } = useGetAllAssignedBookingsQuery(confirmedQueryParams);

  const stalePendingRowsRef = useRef<ReturnType<typeof mapApiBooking>[]>([]);
  const staleAssignedRowsRef = useRef<ReturnType<typeof mapApiBooking>[]>([]);

  const [updateBookingMutation] = useUpdateBookingMutation();
  const assignCheck = useAssignCheck();
  const [showMap, setShowMap] = useState(false);
  const [mapTripId, setMapTripId] = useState<string | null>(null);
  const [editTripId, setEditTripId] = useState<string | null>(null);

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
    /** Shows a reason box in the dialog; its text is passed to onConfirm. */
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

  const [debouncedDriverSearch, setDebouncedDriverSearch] = useState("");

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedDriverSearch(driverSearch.trim()), 350);
    return () => clearTimeout(timer);
  }, [driverSearch]);

  // QA 12/22 round 6 #1: a trip opened from a notification needs the drivers
  // list too (its driver and the Edit driver picker), on any tab. QA 23 Dec
  // retest (P3): so does a trip opened in Edit (Pending Review tab).
  const linkedBookingParam = searchParams.get("bookingId");
  const needDriverList = bookingsNeedDriverList({
    activeTab,
    linkedBookingId: linkedBookingParam,
    editTripId,
  });
  const { data: apiDriversResponse, refetch: refetchDrivers } = useGetDriversQuery(
    { page: 1, limit: 200 },
    { skip: !needDriverList },
  );

  const { data: searchedDriversResponse, isFetching: searchingDrivers } = useGetDriversQuery(
    { page: 1, limit: 50, searchTerm: debouncedDriverSearch },
    { skip: activeTab !== "confirmed" || !debouncedDriverSearch },
  );

  const apiDrivers = useMemo(
    () => (apiDriversResponse?.data || []).map(mapApiDriver),
    [apiDriversResponse],
  );

  const searchedApiDrivers = useMemo(
    () => (searchedDriversResponse?.data || []).map(mapApiDriver),
    [searchedDriversResponse],
  );

  const refresh = () => {
    void refetchPendingBookings();
    void refetchAssignedBookings();
    // Drivers query is skipped on the pending tab — refetch throws if not started.
    if (needDriverList) {
      void refetchDrivers();
    }
  };

  /**
   * `clientWarnings`: checks the driver picker already made (off duty, overlap,
   * vehicle fit). They go into the ONE toast of this action, with the server's
   * `warnings` (rule 2026-12-22: one action, one toast).
   */
  const handleUpdateBooking = async (
    id: string,
    rawPatch: Record<string, any>,
    skipConfirm?: boolean,
    clientWarnings: string[] = [],
  ) => {
    const existingTrip =
      bookingsList.find((t: any) => String(t.id) === String(id) || String(t._id) === String(id)) ??
      (linkedTrip && String(linkedTrip.id) === String(id) ? linkedTrip : undefined);
    // QA 2026-12-22 (D): a pickup time typed by staff is "manual", so a later
    // route / appointment change keeps it (the server warns if it is too late).
    const patchPickup = rawPatch.pickupTime ?? rawPatch.requestedPickup;
    const patch =
      rawPatch.pickupTimeSource === undefined &&
      patchPickup &&
      existingTrip &&
      toApiTime(String(patchPickup)) !== toApiTime(String(existingTrip.pickupTime || ""))
        ? { ...rawPatch, pickupTimeSource: "manual" }
        : rawPatch;
    const ref = tripRef(existingTrip ?? { id });
    const driverObj = existingTrip?.driverId as any;
    const existingDriverId = driverObj
      ? typeof driverObj === "object"
        ? driverObj._id || driverObj.id
        : String(driverObj)
      : "";
    const patchDriverId = patch.driverId !== undefined ? String(patch.driverId || "") : undefined;
    const isDriverAssign =
      patchDriverId !== undefined && patchDriverId !== String(existingDriverId || "");
    const isPendingReview =
      existingTrip?.status === "pending_review" ||
      existingTrip?.status === "pending" ||
      // A trip opened from a notification is judged by its own status, not the tab.
      (activeTab === "pending" && !(linkedTrip && existingTrip === linkedTrip));

    if (isDriverAssign && isPendingReview) {
      actionToast({
        key: `assign:${id}`,
        ok: false,
        title: tripErrorTitle(ref, "Approve the booking before assigning a driver"),
      });
      return;
    }
    if (isDriverAssign && !allowed("assign")) return;

    // Cancelling asks for the reason (Cancel Booking dialog), like the
    // booking panel does, instead of a bare status confirm.
    if (
      !skipConfirm &&
      String(patch.status ?? patch.bookingStatus ?? "").toLowerCase() === "cancelled"
    ) {
      if (!allowed("cancel")) return;
      setCancelTargetId(String(id));
      setShowCancelModal(true);
      return;
    }

    const existingStatus = existingTrip?.status || existingTrip?.rawStatus || "";
    const patchStatus = patch.status || patch.bookingStatus || patch.isApproved;
    const isStatusUpdate =
      patchStatus !== undefined && String(patchStatus) !== String(existingStatus);

    const statusKey = String(patch.status ?? patch.bookingStatus ?? "").toLowerCase();
    const isNoShow = isNoShowStatus(statusKey);
    const toastKey = isDriverAssign ? `assign:${id}` : isNoShow ? `cancel:${id}` : `update:${id}`;

    // R3-5: a required field can't be emptied — nothing is sent, one error toast.
    const missing = requiredFieldError(patch);
    if (missing) {
      actionToast({ key: toastKey, ok: false, title: missing });
      return;
    }
    // QA round 8: pickup before the appointment, as on a new booking.
    const orderError = pickupOrderError(patch, existingTrip);
    if (orderError) {
      actionToast({ key: toastKey, ok: false, title: tripErrorTitle(ref, orderError) });
      return;
    }
    const failTitle = isDriverAssign
      ? patchDriverId
        ? "Failed to assign driver"
        : "Failed to unassign driver"
      : isNoShow
        ? "Failed to mark no-show"
        : "Failed to update booking";

    const executeUpdate = async (reason?: string, conflictReason?: string) => {
      // A no-show needs its reason (typed in the confirm dialog) as noShowReason.
      const payload = withAssignReason(
        isDriverAssign
          ? mapPatchToApiPayload(patch)
          : withStatusReason(mapPatchToApiPayload(patch), isNoShow ? reason : undefined),
        isDriverAssign ? reason || conflictReason : conflictReason,
      );
      const okTitle = tripActionTitle({
        ref,
        status: payload.bookingStatus ?? (isStatusUpdate ? statusKey : ""),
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
            : okTitle,
          patch,
          payload,
          res,
          warnings: mergeAssignWarnings(clientWarnings, responseWarnings(res)),
        });
        actionToast({ key: toastKey, ok: true, ...outcome });
        refresh();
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
        // One toast that names the trip (QA 23 Dec 2026: server errors had no trip number).
        actionToast({
          key: toastKey,
          ok: false,
          title: tripErrorTitle(ref, apiErrorMessage(e, failTitle)),
        });
      }
    };

    if (skipConfirm || (!isDriverAssign && !isStatusUpdate)) {
      await executeUpdate();
      return;
    }

    if (isDriverAssign) {
      const nameOf = (driverId: unknown) =>
        mergedDrivers.find((d) => String(d.id) === String(driverId))?.name;
      // The server sees every trip of the driver, this page only its own rows.
      const check: AssignCheck | null = patch.driverId
        ? await assignCheck({ id, driverId: String(patch.driverId) }).catch(() => null)
        : { warnings: [] };
      if (!check) {
        actionToast({ key: toastKey, ok: false, title: tripErrorTitle(ref, ASSIGN_CHECK_FAILED) });
        return;
      }
      openConfirm({
        ...driverAssignConfirm({
          ref,
          noun: "Booking",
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
      const givenReason = [patch.cancelReason, patch.noShowReason].find(
        (v) => typeof v === "string" && v.trim(),
      ) as string | undefined;
      // R3-3 / R3-9: status shown by its label; a no-show asks for its reason.
      openConfirm({
        ...statusChangeConfirm({
          ref,
          status: statusVal,
          noun: "Booking",
          givenReason,
          removesDriver: Boolean(existingDriverId) && existingTrip?.rawStatus === "assigned",
        }),
        onConfirm: (reason) => executeUpdate(reason),
      });
      return;
    }
  };

  const pendingBookings = useMemo(() => {
    if (activeTab !== "pending") return [];
    if (pendingResponse?.data) {
      const mapped = pendingResponse.data.map(mapApiBooking);
      stalePendingRowsRef.current = mapped;
      return mapped;
    }
    return stalePendingRowsRef.current;
  }, [pendingResponse, activeTab]);

  const assignedBookings = useMemo(() => {
    if (activeTab !== "confirmed") return [];
    if (assignedResponse?.data) {
      const mapped = assignedResponse.data.map(mapApiBooking);
      staleAssignedRowsRef.current = mapped;
      return mapped;
    }
    return staleAssignedRowsRef.current;
  }, [assignedResponse, activeTab]);

  const bookingsList = useMemo(
    () => [...pendingBookings, ...assignedBookings],
    [pendingBookings, assignedBookings],
  );

  const pendingCount = pendingResponse?.pagination?.total;
  const confirmedCount = assignedResponse?.pagination?.total;

  const currentTabBookings = activeTab === "pending" ? pendingBookings : assignedBookings;
  const currentPagination =
    activeTab === "pending" ? pendingResponse?.pagination : assignedResponse?.pagination;
  const loading =
    activeTab === "pending"
      ? pendingLoading && pendingBookings.length === 0
      : assignedLoading && assignedBookings.length === 0;
  const listFetching = activeTab === "pending" ? pendingFetching : assignedFetching;
  const isError = activeTab === "pending" ? pendingError : assignedError;

  const editTrip = editTripId ? bookingsList.find((t: any) => t?.id === editTripId) : null;

  // ?bookingId=… (from a notification): open that trip even when it is not
  // on the current tab / page.
  const linkedBookingId = searchParams.get("bookingId");
  const { data: linkedBookingResponse, isError: linkedBookingError } = useGetBookingByIdQuery(
    linkedBookingId ?? "",
    { skip: !linkedBookingId },
  );
  const linkedTrip = useMemo(
    () =>
      // `[]` = not found / out of scope: nothing to open (not an empty "Rider").
      linkedBookingId && bookingFromByIdResponse(linkedBookingResponse?.data)
        ? mapApiBooking(bookingFromByIdResponse(linkedBookingResponse?.data)!)
        : null,
    [linkedBookingId, linkedBookingResponse],
  );
  const closeLinkedTrip = () =>
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      next.delete("bookingId");
      return next;
    });
  const linkedBookingMissing =
    Boolean(linkedBookingId && linkedBookingResponse) &&
    !bookingFromByIdResponse(linkedBookingResponse?.data);
  useEffect(() => {
    if (!linkedBookingError && !linkedBookingMissing) return;
    actionToast({
      key: `open:${linkedBookingId}`,
      ok: false,
      title: "That booking could not be opened. It may have been removed.",
    });
    closeLinkedTrip();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [linkedBookingError, linkedBookingMissing]);

  const mergedDrivers = useMemo(() => {
    const merged = [...apiDrivers];
    const extra = bookingsList
      .filter((b: any) => b.driverId && b.driverName)
      .map((b: any) => ({
        id: b.driverId,
        name: b.driverName,
        initials: (b.driverName || "")
          .split(" ")
          .map((p: string) => p[0])
          .join("")
          .slice(0, 2)
          .toUpperCase(),
        // No made-up vehicle (QA 2026-12-22 C): unknown until the driver list loads.
        vehicle: undefined,
      }));
    extra.forEach((d: any) => {
      if (!merged.some((x: any) => String(x.id) === String(d.id))) merged.push(d);
    });
    return merged;
  }, [apiDrivers, bookingsList]);

  // Search and county filtering are applied server-side via listParams.
  const filteredTrips = currentTabBookings;

  const totalPages =
    currentPagination?.totalPage || Math.ceil(filteredTrips.length / itemsPerPage) || 1;
  const paginatedBookings = filteredTrips;

  const handleBulkAction = async (action: string) => {
    if (selectedTrips.length === 0) return;
    if (action === "approve" && !allowed("approve")) return;
    if (action === "cancel" && !allowed("cancel")) return;

    if (action === "approve") {
      openConfirm({
        title: "Approve Selected Bookings",
        message: `Are you sure you want to approve ${selectedTrips.length} selected bookings?`,
        confirmText: "Approve All",
        variant: "accent",
        onConfirm: async () => {
          try {
            const results = await Promise.all(
              selectedTrips.map((id) =>
                updateBookingMutation({
                  id,
                  payload: { isApproved: "approved", bookingStatus: "confirmed" },
                }).unwrap(),
              ),
            );
            actionToast({
              key: "bulk-approve",
              ok: true,
              title: `${selectedTrips.length} bookings approved successfully`,
              warnings: results.flatMap(responseWarnings),
            });
            setSelectedTrips([]);
            refresh();
          } catch (e: any) {
            actionToast({
              key: "bulk-approve",
              ok: false,
              title: apiErrorMessage(e, "Failed to approve bookings"),
            });
          }
        },
      });
    } else if (action === "dispatch") {
      const tripsToDispatch = selectedTrips.filter((id) => {
        const t = bookingsList.find((trip: any) => trip.id === id);
        return t && t.driverId;
      });
      if (tripsToDispatch.length === 0) {
        actionToast({
          key: "bulk-dispatch",
          ok: false,
          title: "No selected trips have a driver assigned.",
        });
        return;
      }
      openConfirm({
        title: "Dispatch Selected Trips",
        message: `Are you sure you want to dispatch ${tripsToDispatch.length} selected trips to Live Trips?`,
        confirmText: "Dispatch All",
        variant: "accent",
        onConfirm: async () => {
          try {
            const results = await Promise.all(
              tripsToDispatch.map((id) =>
                updateBookingMutation({
                  id,
                  payload: { bookingStatus: "en_route" },
                }).unwrap(),
              ),
            );
            actionToast({
              key: "bulk-dispatch",
              ok: true,
              title: `${tripsToDispatch.length} trips dispatched to Live Trips`,
              warnings: results.flatMap(responseWarnings),
            });
            setSelectedTrips([]);
            refresh();
          } catch (e: any) {
            actionToast({
              key: "bulk-dispatch",
              ok: false,
              title: apiErrorMessage(e, "Failed to dispatch trips"),
            });
          }
        },
      });
    } else if (action === "cancel") {
      setShowBulkCancelModal(true);
    }
  };

  /**
   * Bulk "Assign" (list toolbar): one confirm, one request per trip, ONE toast
   * for the whole action. Will Call returns waiting for dispatch are skipped.
   */
  const handleBulkAssign = async (
    driverId: string,
    ids: string[],
    clientWarnings: string[] = [],
  ) => {
    if (!driverId || ids.length === 0) return;
    if (!allowed("assign")) return;
    const targets = ids.filter(
      (id) => !bookingsList.find((t: any) => String(t.id) === String(id))?.awaitingWillCall,
    );
    const skipped = ids.length - targets.length;
    if (targets.length === 0) {
      actionToast({
        key: "bulk-assign",
        ok: false,
        title: "Will Call returns get a driver only after dispatch activates them.",
      });
      return;
    }
    const driver = mergedDrivers.find((d) => String(d.id) === String(driverId));
    const driverName = driver?.name || "the selected driver";
    const checked = await bulkAssignCheck({
      trips: targets.map((id) => {
        const t = bookingsList.find((b: any) => String(b.id) === String(id));
        return { id, label: tripRef(t ?? { id }), scheduledTime: t?.scheduledTime };
      }),
      clientWarnings,
      check: (id) => assignCheck({ id, driverId }),
    }).catch(() => null);
    if (!checked) {
      actionToast({ key: "bulk-assign", ok: false, title: ASSIGN_CHECK_FAILED });
      return;
    }
    const { warnings, needsReason } = checked;
    const question = `Assign ${driverName} to ${targets.length} selected ${targets.length === 1 ? "trip" : "trips"}?`;
    openConfirm({
      title: "Assign Driver",
      message: warnings.length ? `${question} Check first: ${warnings.join(" ")}` : question,
      confirmText: warnings.length ? "Assign Anyway" : "Assign Driver",
      variant: warnings.length ? "warning" : "primary",
      ...(needsReason ? { reasonLabel: ASSIGN_REASON_LABEL, reasonRequired: true } : {}),
      onConfirm: async (reason) => {
        const results = await Promise.allSettled(
          targets.map((id) =>
            updateBookingMutation({
              id,
              payload: withAssignReason(mapPatchToApiPayload(driverAssignPatch(driverId)), reason),
            }).unwrap(),
          ),
        );
        const done = results.filter((r) => r.status === "fulfilled");
        const failed = results.flatMap((r, i) =>
          r.status === "rejected"
            ? [
                `${tripRef(bookingsList.find((t: any) => String(t.id) === String(targets[i])) ?? { id: targets[i] })}: ${apiErrorMessage(r.reason, "not assigned")}`,
              ]
            : [],
        );
        actionToast({
          key: "bulk-assign",
          ok: done.length > 0,
          title: done.length
            ? `${driverName} assigned to ${done.length} ${done.length === 1 ? "trip" : "trips"}`
            : "Failed to assign driver",
          warnings: [
            ...mergeAssignWarnings(
              clientWarnings,
              done.flatMap((r) => responseWarnings((r as PromiseFulfilledResult<unknown>).value)),
            ),
            ...failed,
            skipped ? `${skipped} Will Call ${skipped === 1 ? "return" : "returns"} skipped` : null,
          ],
        });
        // Trips that were not assigned stay ticked.
        setSelectedTrips(targets.filter((_, i) => results[i].status === "rejected"));
        refresh();
      },
    });
  };

  const toggleSelectAll = () => {
    const pageIds = paginatedBookings.map((t: any) => t.id);
    const allSelected = pageIds.every((id: string) => selectedTrips.includes(id));
    if (allSelected) {
      setSelectedTrips((prev) => prev.filter((id) => !pageIds.includes(id)));
    } else {
      setSelectedTrips((prev) => [...new Set([...prev, ...pageIds])]);
    }
  };

  const toggleSelectTrip = (id: string) => {
    setSelectedTrips((prev) => (prev.includes(id) ? prev.filter((t) => t !== id) : [...prev, id]));
  };

  const handleAssign = async (driverId: string, clientWarnings: string[] = []) => {
    if (!selectedBookingId) return;
    if (!allowed("assign")) return;
    const bookingId = selectedBookingId;
    const driver = mergedDrivers.find((d) => String(d.id) === String(driverId));
    const driverName = driver?.name || "Selected Driver";
    const ref = tripRef(selectedBooking ?? { id: bookingId });
    const check: AssignCheck | null = await assignCheck({ id: bookingId, driverId }).catch(
      () => null,
    );
    if (!check) {
      actionToast({
        key: `assign:${bookingId}`,
        ok: false,
        title: tripErrorTitle(ref, ASSIGN_CHECK_FAILED),
      });
      return;
    }
    openConfirm({
      ...driverAssignConfirm({
        ref,
        noun: "Booking",
        driverName,
        warnings: mergeAssignWarnings(clientWarnings, check.warnings),
        needsReason: check.needsReason,
      }),
      onConfirm: (reason) => assign(reason),
    });
    async function assign(reason?: string): Promise<void> {
      try {
        const res = await updateBookingMutation({
          id: bookingId,
          payload: withAssignReason(
            { driverId, bookingStatus: "assigned", isApproved: "approved" },
            reason,
          ),
        }).unwrap();
        actionToast({
          key: `assign:${bookingId}`,
          ok: true,
          title: `Driver assigned to ${ref} — ready to dispatch`,
          warnings: mergeAssignWarnings(clientWarnings, responseWarnings(res)),
        });
        setIsAssigning(false);
        refresh();
      } catch (e: any) {
        if (!reason && isAssignReasonRefusal(e)) {
          setTimeout(() =>
            openConfirm({
              ...assignReasonConfirm(`${ref}: ${apiErrorMessage(e)}`),
              onConfirm: (why) => assign(why),
            }),
          );
          return;
        }
        actionToast({
          key: `assign:${bookingId}`,
          ok: false,
          title: tripErrorTitle(ref, apiErrorMessage(e, "Failed to assign driver")),
        });
      }
    }
  };

  const openBooking = (id: string) => {
    setSelectedBookingId(id);
    setIsAssigning(false);
  };

  const closeBooking = () => {
    setSelectedBookingId(null);
    setIsAssigning(false);
  };

  const handleDispatch = async (id?: any) => {
    const targetId = typeof id === "string" ? id : selectedBookingId;
    if (!targetId) return;
    const targetTrip = bookingsList.find((t: any) => t.id === targetId);
    if (!targetTrip?.driverId) {
      actionToast({
        key: `dispatch:${targetId}`,
        ok: false,
        title: "Cannot dispatch: No driver assigned",
      });
      return;
    }
    const ref = tripRef(targetTrip);
    openConfirm({
      title: "Dispatch Trip",
      message: `Are you sure you want to dispatch Booking ${ref} to Live Trips?`,
      confirmText: "Dispatch Trip",
      variant: "accent",
      onConfirm: async () => {
        try {
          const res = await updateBookingMutation({
            id: targetId,
            payload: { bookingStatus: "en_route" },
          }).unwrap();
          actionToast({
            key: `dispatch:${targetId}`,
            ok: true,
            title: `${ref} dispatched to Live Trips`,
            warnings: responseWarnings(res),
          });
          if (targetId === selectedBookingId) closeBooking();
          refresh();
        } catch (e: any) {
          actionToast({
            key: `dispatch:${targetId}`,
            ok: false,
            title: apiErrorMessage(e, "Failed to dispatch trip"),
          });
        }
      },
    });
  };

  const handleReject = () => {
    if (!allowed("cancel")) return;
    setCancelTargetId(null);
    setShowCancelModal(true);
  };

  /** QA 2026-12-22 (A): the trip panel's Cancel Trip opens the main cancel dialog. */
  const openCancelFor = (id: string) => {
    if (!allowed("cancel")) return;
    setCancelTargetId(String(id));
    setShowCancelModal(true);
  };

  const handleApprove = async (id?: any) => {
    const targetId = typeof id === "string" ? id : selectedBookingId;
    if (!targetId) return;
    if (!allowed("approve")) return;
    const ref = tripRef(
      bookingsList.find((t: any) => String(t.id) === String(targetId)) ??
        (linkedTrip && String(linkedTrip.id) === String(targetId) ? linkedTrip : { id: targetId }),
    );
    openConfirm({
      title: "Approve Booking",
      message: `Are you sure you want to approve Booking ${ref}?`,
      confirmText: "Approve Booking",
      variant: "accent",
      onConfirm: async () => {
        try {
          const res = await updateBookingMutation({
            id: targetId,
            payload: { isApproved: "approved", bookingStatus: "confirmed" },
          }).unwrap();
          actionToast({
            key: `approve:${targetId}`,
            ok: true,
            title: `${ref} approved — moved to Ready to Assign`,
            warnings: responseWarnings(res),
          });
          refresh();
        } catch (e: any) {
          console.error(e);
          actionToast({
            key: `approve:${targetId}`,
            ok: false,
            title: apiErrorMessage(e, "Failed to approve booking"),
          });
        }
      },
    });
  };

  const hoursUntilPickup = (iso?: string) => {
    if (!iso) return undefined;
    const t = new Date(iso).getTime();
    if (Number.isNaN(t)) return undefined;
    return (t - Date.now()) / 36e5;
  };

  const applyCancelToTrip = (trip: any, reason: string) => {
    const isNoShow = /no.?show/i.test(reason);
    const penalty = quotePenalty({
      kind: isNoShow ? "no_show" : "late_cancel",
      fundingSourceId: trip?.fundingSourceId,
      fundingSource: trip?.fundingSource,
      hoursBeforePickup: hoursUntilPickup(trip?.scheduledTime),
      tripDate: trip?.scheduledTime,
    });
    return {
      status: isNoShow ? "no_show" : "cancelled",
      cancelReason: reason,
      passengerCopay: penalty.passengerCopay,
      copay: penalty.passengerCopay,
      fundingSourceCharge: penalty.fundingSourceCharge,
      costToCounty: penalty.fundingSourceCharge,
      cost: penalty.fundingSourceCharge,
    };
  };

  const selectedBooking = selectedBookingId
    ? bookingsList.find((t: any) => t?.id === selectedBookingId)
    : null;
  const selectedCancelPolicy = selectedBooking
    ? findFundingPolicy(
        selectedBooking.fundingSourceId || selectedBooking.fundingSource || undefined,
      )
    : null;
  const cancelId = cancelTargetId ?? selectedBookingId;
  const cancelTrip = cancelId
    ? (bookingsList.find(
        (t: any) => String(t?.id) === String(cancelId) || String(t?._id) === String(cancelId),
      ) ?? (linkedTrip && String(linkedTrip.id) === String(cancelId) ? linkedTrip : null))
    : null;
  const cancelPolicy = cancelTrip
    ? findFundingPolicy(cancelTrip.fundingSourceId || cancelTrip.fundingSource || undefined)
    : null;
  const assignedDriver = selectedBooking?.driverId
    ? mergedDrivers.find((d: any) => d.id === selectedBooking.driverId)
    : null;

  const driverQuery = driverSearch.toLowerCase().trim();
  const smartDrivers = [...(mergedDrivers || [])]
    .concat(
      searchedApiDrivers.filter(
        (d) => !(mergedDrivers || []).some((x: any) => String(x.id) === String(d.id)),
      ),
    )
    .filter((d: any) => {
      if (driverQuery) {
        const hay = [d?.name, d?.id, d?.phone, d?.contact, d?.email]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return hay.includes(driverQuery);
      }
      return isVehicleMatch(d, selectedBooking);
    })
    .map((driver: any) => {
      const activeTrips = bookingsList.filter(
        (t: any) =>
          t?.driverId === driver?.id &&
          ["assigned", "confirmed", "in-progress", "en_route"].includes(t?.status) &&
          t?.id !== selectedBookingId,
      );
      const hasConflict = activeTrips.some((t: any) =>
        hasTimeConflict(t, selectedBooking?.scheduledTime || null),
      );
      return { ...driver, hasConflict };
    });

  if (loading && bookingsList.length === 0) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
          <p className="text-sm text-ink-4">Loading bookings...</p>
        </div>
      </div>
    );
  }

  if (isError && bookingsList.length === 0) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-3 text-center">
          <p className="text-sm font-medium text-ink">Could not load bookings</p>
          <p className="text-xs text-ink-4">Check your connection and try again.</p>
          <Button variant="primary" onClick={() => refresh()}>
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 h-[calc(100vh-8rem)]   duration-500">
      {isError && !listFetching && <ListLoadError onRetry={refresh} />}
      {showManualModal && (
        <ManualTripModal
          trips={bookingsList}
          onClose={() => setShowManualModal(false)}
          onSave={() => {
            actionToast({ key: "create-booking", ok: true, title: "Manual booking created" });
            setShowManualModal(false);
            refresh();
          }}
        />
      )}

      {showBulkCancelModal && (
        <CancelTripModal
          count={selectedTrips.length}
          onClose={() => setShowBulkCancelModal(false)}
          freeCancelHours={selectedCancelPolicy?.freeCancelHours}
          lateCancelCharge={selectedCancelPolicy?.lateCancelCharge}
          noShowCharge={selectedCancelPolicy?.noShowCharge}
          onConfirm={async (reason, note) => {
            try {
              // Per trip: still waiting for approval = declined (rejected);
              // anything else = cancelled, approval left as it is.
              const noShow = isNoShowStatus(cancelDialogPayload(null, reason).bookingStatus);
              const declinedCount = noShow
                ? 0
                : selectedTrips.filter((id) =>
                    isAwaitingApproval(
                      bookingsList.find(
                        (t: any) => String(t?.id) === String(id) || String(t?._id) === String(id),
                      ),
                    ),
                  ).length;
              const results = await Promise.all(
                selectedTrips.map((id) =>
                  updateBookingMutation({
                    id,
                    payload: cancelDialogPayload(
                      bookingsList.find(
                        (t: any) => String(t?.id) === String(id) || String(t?._id) === String(id),
                      ),
                      reason,
                      note,
                    ),
                  }).unwrap(),
                ),
              );
              const cancelledCount = selectedTrips.length - declinedCount;
              actionToast({
                key: "bulk-cancel",
                ok: true,
                warnings: results.flatMap(responseWarnings),
                title: [
                  cancelledCount
                    ? `${cancelledCount} ${cancelledCount === 1 ? "booking" : "bookings"} ${noShow ? "marked as no-show" : "cancelled"}`
                    : "",
                  declinedCount
                    ? `${declinedCount} ${declinedCount === 1 ? "booking" : "bookings"} declined`
                    : "",
                ]
                  .filter(Boolean)
                  .join(", "),
              });
              setSelectedTrips([]);
              setShowBulkCancelModal(false);
              refresh();
            } catch (e: any) {
              actionToast({
                key: "bulk-cancel",
                ok: false,
                title: apiErrorMessage(e, "Failed to cancel bookings"),
              });
            }
          }}
        />
      )}

      {showCancelModal && (
        <CancelTripModal
          onClose={() => {
            setShowCancelModal(false);
            setCancelTargetId(null);
          }}
          freeCancelHours={cancelPolicy?.freeCancelHours}
          lateCancelCharge={cancelPolicy?.lateCancelCharge}
          noShowCharge={cancelPolicy?.noShowCharge}
          bookingId={cancelId ? String(cancelId) : undefined}
          tripLabel={cancelId ? tripRef(cancelTrip ?? { id: cancelId }) : undefined}
          onSeriesCancelled={() => {
            if (cancelId === selectedBookingId) closeBooking();
            if (cancelId === editTripId) setEditTripId(null);
            refresh();
          }}
          onConfirm={async (reason, note) => {
            if (cancelId && cancelTrip) {
              // Still waiting for approval = declined; otherwise cancelled
              // (a cancel never sets the "rejected" approval).
              const ref = tripRef(cancelTrip);
              // R3-4: "Rider No-Show" is saved as No Show (no-show charge), not Cancelled.
              const payload = cancelDialogPayload(cancelTrip, reason, note);
              const noShow = isNoShowStatus(payload.bookingStatus);
              const pendingTrip = !noShow && isAwaitingApproval(cancelTrip);
              try {
                const res = await updateBookingMutation({ id: cancelId, payload }).unwrap();
                actionToast({
                  key: `cancel:${cancelId}`,
                  ok: true,
                  title: tripActionTitle({
                    ref,
                    status: payload.bookingStatus,
                    declined: pendingTrip,
                  }),
                  warnings: responseWarnings(res),
                });
                if (cancelId === selectedBookingId) closeBooking();
                if (cancelId === editTripId) setEditTripId(null);
                refresh();
              } catch (e: any) {
                actionToast({
                  key: `cancel:${cancelId}`,
                  ok: false,
                  title: apiErrorMessage(
                    e,
                    noShow
                      ? "Failed to mark no-show"
                      : pendingTrip
                        ? "Failed to decline booking"
                        : "Failed to cancel booking",
                  ),
                });
              }
            }
            setCancelTargetId(null);
            setShowCancelModal(false);
          }}
        />
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="type-page-title">Bookings</h1>
          <p className="text-sm text-ink-4 mt-0.5">Review, approve and dispatch ride bookings</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setShowMap((v) => !v)}
            title={showMap ? "Hide map" : "Show map"}
            className={`inline-flex items-center gap-2 px-3 h-9 rounded-xl text-xs font-semibold border transition-colors ${showMap ? "bg-primary text-white border-primary shadow-md" : "bg-white text-ink-3 border-line hover:text-ink hover:bg-bg"}`}
          >
            <MapIcon size={15} />
            {showMap ? "Hide Map" : "Show Map"}
          </button>
          <Button variant="primary" icon={Plus} onClick={() => navigate("/create-booking")}>
            Manual Entry
          </Button>
        </div>
      </div>

      <div className="flex flex-col items-start gap-5 xl:flex-row">
        <div className="flex-1 w-full min-w-0">
          <BookingsList
            activeTab={activeTab}
            setActiveTab={setActiveTab}
            bookingSearch={bookingSearch}
            setBookingSearch={setBookingSearch}
            countyFilter={countyFilter}
            setCountyFilter={(v: string) => {
              setCountyFilter(v);
              setCurrentPage(1);
            }}
            willCallOnly={willCallOnly}
            setWillCallOnly={(v: boolean) => {
              setWillCallOnly(v);
              setCurrentPage(1);
            }}
            assignFilter={assignFilter}
            setAssignFilter={(v: DriverAssignmentFilter) => {
              setAssignFilter(v);
              setCurrentPage(1);
            }}
            pendingCount={pendingCount}
            confirmedCount={confirmedCount}
            filteredTrips={filteredTrips}
            paginatedBookings={paginatedBookings}
            selectedTrips={selectedTrips}
            toggleSelectAll={toggleSelectAll}
            toggleSelectTrip={toggleSelectTrip}
            openBooking={openBooking}
            selectedBookingId={selectedBookingId}
            handleApprove={handleApprove}
            setIsAssigning={setIsAssigning}
            currentPage={currentPage}
            totalPages={totalPages}
            itemsPerPage={itemsPerPage}
            setItemsPerPage={setItemsPerPage}
            setCurrentPage={setCurrentPage}
            trips={bookingsList}
            drivers={mergedDrivers}
            totalItems={currentPagination?.total ?? filteredTrips.length}
            setSelectedTrips={setSelectedTrips}
            handleBulkAction={handleBulkAction}
            bulkAssign={handleBulkAssign}
            updateTrip={handleUpdateBooking}
            onEditTrip={(id) => setEditTripId(id)}
            onRowSelect={(id) => {
              setMapTripId(id);
              setShowMap(true);
            }}
            selectedMapId={mapTripId}
            isFetching={listFetching}
          />
        </div>
        {showMap && (
          <TripHistoryMap
            trips={filteredTrips}
            drivers={mergedDrivers}
            selectedId={mapTripId}
            onSelect={setMapTripId}
            onOpenDetails={(id) => setEditTripId(id)}
            onClose={() => setShowMap(false)}
            plotAll
            title="Dispatch Map"
            totalCount={currentPagination?.total}
            onShowRow={(id) => {
              const row = document.querySelector(`[data-booking-row="${CSS.escape(id)}"]`);
              row?.scrollIntoView({ block: "center", behavior: "smooth" });
            }}
          />
        )}
      </div>

      {selectedBooking && (
        <BookingDetailsSidebar
          selectedBooking={selectedBooking}
          assignedDriver={assignedDriver}
          smartDrivers={smartDrivers}
          activeTab={activeTab}
          closeBooking={closeBooking}
          handleAssign={handleAssign}
          handleReject={handleReject}
          handleApprove={() => handleApprove(selectedBookingId)}
          handleDispatch={() => handleDispatch(selectedBookingId)}
          driverSearch={driverSearch}
          setDriverSearch={setDriverSearch}
          driversSearching={searchingDrivers}
          onEditDetails={(id) => setEditTripId(id)}
        />
      )}

      {linkedTrip && !editTrip && (
        <TripDetailsModal
          key={`linked-${linkedTrip.id}`}
          trip={linkedTrip}
          drivers={mergedDrivers}
          allTrips={bookingsList}
          onClose={closeLinkedTrip}
          onUpdate={handleUpdateBooking}
          onCancelTrip={openCancelFor}
          onApprove={(id) => handleApprove(id)}
        />
      )}

      {editTrip && (
        <TripDetailsModal
          key={editTrip.id}
          trip={editTrip}
          drivers={mergedDrivers}
          allTrips={bookingsList}
          onClose={() => setEditTripId(null)}
          onUpdate={handleUpdateBooking}
          onCancelTrip={openCancelFor}
          startInEdit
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
    </div>
  );
};

export default Bookings;
