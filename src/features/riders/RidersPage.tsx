import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertTriangle, Check, Loader2, UserPlus } from "lucide-react";
import { Button } from "@/shared/components/ui";
import { CreateRiderModal } from "@/features/riders/components/CreateRiderModal";
import {
  useGetRidersQuery,
  useGetRiderHistoryQuery,
  useUpdateRiderCoPayExemptMutation,
  type IRider,
} from "@/redux/api/ridersApi";
import { useGetAuthUserByIdQuery, useToggleUserBannedMutation } from "@/redux/api/userApi";
import { mapApiBooking, apiErrorMessage } from "@/features/bookings/utils/helpers";
import { mapApiRider } from "@/features/riders/utils/helpers";
import toast from "react-hot-toast";

import { RiderProfile, RiderKpiStrip, RidersTable, EditRiderModal } from "@/features/riders";

const Riders = ({ role }: { role?: string | null }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState(searchParams.get("searchTerm") || "");
  const selectedRiderId = searchParams.get("riderId");
  const setSelectedRiderId = (riderId: string | null) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (riderId) next.set("riderId", riderId);
      else next.delete("riderId");
      return next;
    });
    setHistoryPage(1);
  };
  const [historyPage, setHistoryPage] = useState(1);
  const historyLimit = 10;
  const [currentPage, setCurrentPage] = useState(1);
  const [profileTab, setProfileTab] = useState<"overview" | "trips">("overview");
  const [copiedPhone, setCopiedPhone] = useState(false);
  const [openStatusId, setOpenStatusId] = useState<string | null>(null);
  const [itemsPerPage, setItemsPerPage] = useState(10);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editSuccessToast, setEditSuccessToast] = useState(false);
  const [overrides, setOverrides] = useState<Record<string, any>>({});

  const listParams = useMemo(
    () => ({
      page: currentPage,
      limit: itemsPerPage,
      ...(search.trim() ? { searchTerm: search.trim() } : {}),
    }),
    [currentPage, itemsPerPage, search],
  );

  const {
    data: ridersResponse,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetRidersQuery(listParams, {
    refetchOnMountOrArgChange: true,
  });
  const [toggleUserBanned, { isLoading: isBanToggling }] = useToggleUserBannedMutation();
  const [updateCoPayExempt, { isLoading: isCoPayToggling }] = useUpdateRiderCoPayExemptMutation();

  const { data: historyResponse, isFetching: historyLoading } = useGetRiderHistoryQuery(
    { id: selectedRiderId || "", page: historyPage, limit: historyLimit },
    { skip: !selectedRiderId, refetchOnMountOrArgChange: true },
  );

  const {
    data: userDetailResponse,
    isLoading: userDetailLoading,
    isFetching: userDetailFetching,
  } = useGetAuthUserByIdQuery(selectedRiderId || "", {
    skip: !selectedRiderId,
    refetchOnMountOrArgChange: true,
  });

  const riders = useMemo(() => {
    return (ridersResponse?.data || []).map((rider) => {
      const mapped = mapApiRider(rider);
      return { ...mapped, ...(overrides[mapped.id] || {}) };
    });
  }, [ridersResponse, overrides]);

  const pagination = ridersResponse?.pagination;
  const riderTrips = useMemo(
    () => (historyResponse?.data || []).map(mapApiBooking),
    [historyResponse],
  );
  const historyPagination = historyResponse?.pagination;

  const handleCopyPhone = (phone: string) => {
    navigator.clipboard.writeText(phone);
    setCopiedPhone(true);
    setTimeout(() => setCopiedPhone(false), 2000);
  };

  const toggleRiderBan = async (riderId: string, riderName?: string) => {
    const rider = riders.find((r) => r.id === riderId);
    const isBanned = rider?.status === "banned" || rider?.isBanned;
    try {
      const res = await toggleUserBanned(riderId).unwrap();
      setOverrides((prev) => {
        const { [riderId]: _, ...rest } = prev;
        return rest;
      });
      const nextBanned = res.data?.isBanned ?? !isBanned;
      toast.success(
        res.message ||
          (nextBanned
            ? `${riderName || rider?.name || "Rider"} has been banned`
            : `${riderName || rider?.name || "Rider"} is active again`),
      );
      void refetch();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update ban status"));
      throw err;
    }
  };

  /** Turn "100% free" (no co-pay, no card) on or off. */
  const toggleRiderCoPayExempt = async (riderId: string, current: boolean) => {
    try {
      const res = await updateCoPayExempt({ id: riderId, isCoPayExempt: !current }).unwrap();
      const next = res.data?.isCoPayExempt ?? !current;
      setOverrides((prev) => ({
        ...prev,
        [riderId]: { ...(prev[riderId] || {}), isCoPayExempt: next },
      }));
      toast.success(res.message || (next ? "Rider is now 100% free" : "Rider now pays the co-pay"));
      void refetch();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update 100% free status"));
    }
  };

  const updateRiderStatus = async (riderId: string, status: string) => {
    const rider = riders.find((r) => r.id === riderId);
    const isBanned = rider?.status === "banned" || rider?.isBanned;
    const needsBanToggle = (status === "banned" && !isBanned) || (status === "active" && isBanned);

    if (needsBanToggle) {
      await toggleRiderBan(riderId, rider?.name);
      return;
    }

    setOverrides((prev) => ({ ...prev, [riderId]: { ...(prev[riderId] || {}), status } }));
    toast.success(`${rider?.name || "Rider"} marked as ${status}`);
  };

  // Edit Rider saves on the server (QA-01/02 Rev4); drop any local value so
  // the refetched rider shows.
  const clearRiderOverrides = (riderId: string) => {
    setOverrides((prev) => {
      const { [riderId]: _, ...rest } = prev;
      return rest;
    });
  };

  const historyUser = historyResponse?.data?.[0]?.userId;
  const selectedRider = useMemo(() => {
    if (!selectedRiderId) return null;

    const fromList = riders.find((r) => r.id === selectedRiderId);
    const fromHistory =
      historyUser && typeof historyUser === "object" && historyUser._id === selectedRiderId
        ? mapApiRider(historyUser as IRider)
        : null;
    const fromDetail = userDetailResponse?.data ? mapApiRider(userDetailResponse.data) : null;

    const merged = {
      ...(fromList || fromHistory || {}),
      ...(fromDetail || {}),
      ...(overrides[selectedRiderId] || {}),
    };

    if (!merged.id && !merged._id) return null;
    return merged;
  }, [selectedRiderId, riders, historyUser, userDetailResponse, overrides]);

  const detailBootLoading =
    Boolean(selectedRiderId) && (userDetailLoading || userDetailFetching) && !userDetailResponse;

  const totalItems = pagination?.total ?? riders.length;
  const totalPages = pagination?.totalPage || Math.ceil(totalItems / itemsPerPage) || 1;
  const paginatedRiders = riders;

  if (isLoading) {
    return (
      <div className="flex flex-col gap-6   duration-300 pb-12">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="w-48 h-8 bg-line-2 rounded-xl animate-pulse"></div>
            <div className="w-64 h-4 bg-line-2 rounded-lg animate-pulse"></div>
          </div>
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-bg rounded-2xl animate-pulse"></div>
          ))}
        </div>
        <div className="h-[400px] bg-bg rounded-2xl animate-pulse"></div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-center">
        <AlertTriangle size={48} className="text-urgent mb-4 opacity-50" />
        <h3 className="text-lg font-semibold text-ink mb-2">Failed to load riders</h3>
        <p className="text-ink-3 text-sm mb-4">
          {(error as any)?.data?.message ||
            (error as any)?.error ||
            "Unable to fetch riders from the API"}
        </p>
        <button
          onClick={() => refetch()}
          className="px-4 py-2 rounded-xl bg-primary text-white text-sm font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  if (selectedRiderId && !selectedRider && (historyLoading || detailBootLoading)) {
    return (
      <div className="flex flex-col items-center justify-center py-20 gap-3">
        <Loader2 size={28} className="text-primary animate-spin" />
        <p className="text-sm text-ink-4">Loading rider...</p>
      </div>
    );
  }

  if (selectedRider) {
    return (
      <>
        {showEditModal && (
          <EditRiderModal
            rider={selectedRider}
            onClose={() => setShowEditModal(false)}
            onSave={() => {
              clearRiderOverrides(selectedRider.id);
              setShowEditModal(false);
              setEditSuccessToast(true);
              setTimeout(() => setEditSuccessToast(false), 3000);
            }}
          />
        )}

        {editSuccessToast && (
          <div className="fixed bottom-6 right-6 z-50 flex items-center gap-2 bg-accent text-white px-4 py-2.5 rounded-xl shadow-lg   duration-300">
            <Check size={15} /> Rider profile updated successfully
          </div>
        )}

        <RiderProfile
          selectedRider={selectedRider}
          detailLoading={detailBootLoading}
          trips={riderTrips}
          tripsLoading={historyLoading}
          tripsTotal={historyPagination?.total ?? riderTrips.length}
          tripsPage={historyPage}
          tripsTotalPages={historyPagination?.totalPage || 1}
          tripsPerPage={historyLimit}
          onTripsPageChange={setHistoryPage}
          role={role}
          onBack={() => {
            setSelectedRiderId(null);
            setProfileTab("overview");
          }}
          profileTab={profileTab}
          setProfileTab={setProfileTab}
          copiedPhone={copiedPhone}
          onCopyPhone={handleCopyPhone}
          onEditRider={() => setShowEditModal(true)}
          onToggleBan={() => void toggleRiderBan(selectedRider.id, selectedRider.name)}
          banToggleLoading={isBanToggling}
          onToggleCoPayExempt={() =>
            void toggleRiderCoPayExempt(selectedRider.id, Boolean(selectedRider.isCoPayExempt))
          }
          coPayToggleLoading={isCoPayToggling}
        />
      </>
    );
  }

  return (
    <div className="flex flex-col gap-6   duration-300 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="type-page-title">Riders</h1>
          <p className="text-sm text-ink-4 mt-0.5">
            Manage rider profiles, mobility needs and trip history
          </p>
        </div>
        <Button onClick={() => setShowCreateModal(true)}>
          <UserPlus size={16} /> New Rider
        </Button>
      </div>
      {showCreateModal && <CreateRiderModal onClose={() => setShowCreateModal(false)} />}

      <RiderKpiStrip
        riders={riders}
        total={pagination?.total}
        statusCounts={ridersResponse?.statusCounts}
      />

      <RidersTable
        search={search}
        setSearch={setSearch}
        currentPage={currentPage}
        setCurrentPage={setCurrentPage}
        totalPages={totalPages}
        paginatedRiders={paginatedRiders}
        filteredCount={totalItems}
        itemsPerPage={itemsPerPage}
        setItemsPerPage={setItemsPerPage}
        onRiderClick={setSelectedRiderId}
        updateRiderStatus={updateRiderStatus}
        openStatusId={openStatusId}
        setOpenStatusId={setOpenStatusId}
      />
    </div>
  );
};

export default Riders;
