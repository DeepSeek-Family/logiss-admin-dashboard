import React from "react";
import {
  Phone,
  Mail,
  MapPin,
  Activity,
  Star,
  ShieldCheck,
  Copy,
  User,
  Repeat,
  ChevronLeft,
  Loader2,
  Ban,
  BadgeDollarSign,
} from "lucide-react";
import { Badge, Button, Pagination } from "@/shared/components/ui";
import { formatShortDate, formatTime, formatWallClock, tripTypeLabel, formatTripId } from "@/utils/helpers";
import { displayDob, calculateAge, formatRiderCurrency } from "../utils/helpers";
import {
  TripRouteRow,
  TripRouteMapsLink,
  tripRouteMapsProps,
  TRIP_STATUS_VARIANT,
} from "./RouteTimeline";
import { PersonNotificationsSection } from "@/features/notifyManagement/components/PersonNotificationsSection";

interface RiderProfileProps {
  selectedRider: any;
  trips: any[];
  tripsLoading?: boolean;
  tripsTotal?: number;
  tripsPage?: number;
  tripsTotalPages?: number;
  tripsPerPage?: number;
  onTripsPageChange?: (page: number) => void;
  role?: string | null;
  onBack: () => void;
  profileTab: "overview" | "trips";
  setProfileTab: (tab: "overview" | "trips") => void;
  copiedPhone: boolean;
  onCopyPhone: (phone: string) => void;
  onEditRider?: () => void;
  onToggleBan?: () => void;
  banToggleLoading?: boolean;
  /** Turn "100% free" (no co-pay, no card) on or off. */
  onToggleCoPayExempt?: () => void;
  coPayToggleLoading?: boolean;
  detailLoading?: boolean;
}

export const RiderProfile: React.FC<RiderProfileProps> = ({
  selectedRider,
  trips,
  tripsLoading,
  tripsTotal,
  tripsPage = 1,
  tripsTotalPages = 1,
  tripsPerPage = 10,
  onTripsPageChange,
  role,
  onBack,
  profileTab,
  setProfileTab,
  copiedPhone,
  onCopyPhone,
  onEditRider,
  onToggleBan,
  banToggleLoading,
  onToggleCoPayExempt,
  coPayToggleLoading,
  detailLoading,
}) => {
  const isCoPayExempt = Boolean(selectedRider?.isCoPayExempt);
  const isBanned = selectedRider?.status === "banned" || selectedRider?.isBanned;
  const TABS = [
    { id: "overview", label: "Overview", icon: User },
    { id: "trips", label: "Trip history", icon: Repeat },
  ];

  return (
    <div className="  duration-300 pb-12">
      {/* ── BREADCRUMB ───────────────────────────── */}
      <div className="flex items-center gap-1.5 text-sm text-ink-4 mb-6">
        <button
          onClick={onBack}
          className="flex items-center gap-1 hover:text-ink transition-colors"
        >
          <ChevronLeft size={15} /> Riders
        </button>
        <span>/</span>
        <span className="text-ink font-medium">{selectedRider?.name}</span>
      </div>

      {/* ── PROFILE HEADER ───────────────────────── */}
      {/* Wraps instead of overlapping: the actions drop below the name when the row is too narrow. */}
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-4 mb-6">
        {/* Left */}
        <div className="flex items-center gap-4 min-w-0 flex-1 basis-80">
          <div className="relative shrink-0">
            {selectedRider?.image ? (
              <img
                src={selectedRider.image}
                alt={selectedRider.name}
                className="w-20 h-20 rounded-2xl object-cover border border-line-2"
              />
            ) : (
              <div className="w-20 h-20 rounded-2xl bg-primary-light flex items-center justify-center text-primary text-xl font-bold border border-line-2">
                {selectedRider?.initials || "?"}
              </div>
            )}
            {selectedRider?.status === "active" && (
              <span className="absolute -bottom-1 -right-1 w-4 h-4 bg-accent rounded-full border-2 border-white" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 mb-1">
              <h1 className="text-2xl font-bold text-ink break-words min-w-0">
                {selectedRider?.name || "Unknown"}
              </h1>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-0.5 rounded-full ${
                  selectedRider?.status === "active"
                    ? "text-accent bg-accent/10"
                    : selectedRider?.status === "banned"
                      ? "text-urgent bg-urgent/10"
                      : "text-ink-3 bg-bg border border-line-2"
                }`}
              >
                <span
                  className={`w-1.5 h-1.5 rounded-full ${
                    selectedRider?.status === "active"
                      ? "bg-accent"
                      : selectedRider?.status === "banned"
                        ? "bg-urgent"
                        : "bg-ink-3"
                  }`}
                />
                {(selectedRider?.status || "inactive").charAt(0).toUpperCase() +
                  (selectedRider?.status || "inactive").slice(1)}
              </span>
              {selectedRider?.county && (
                <span className="text-xs font-medium text-primary bg-primary/5 border border-primary/20 px-2.5 py-0.5 rounded-full">
                  {selectedRider.county}
                </span>
              )}
              {selectedRider?.source && (
                <span className="text-xs font-medium text-primary bg-primary/5 border border-primary/20 px-2 py-0.5 rounded-full">
                  {selectedRider.source}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ink-4">
              {selectedRider?.rating != null && (
                <span className="flex items-center gap-1">
                  <Star size={13} className="text-warning fill-warning" /> {selectedRider.rating}{" "}
                  rating
                </span>
              )}
              <span className="bg-bg px-2 py-0.5 rounded border border-line-2 text-xs text-ink-3">
                ID: {selectedRider?.passengerId || selectedRider?.id || "—"}
              </span>
              {selectedRider?.authorizationId && (
                <span className="bg-primary/5 px-2 py-0.5 rounded border border-primary/20 text-xs text-primary">
                  AUTH: {selectedRider.authorizationId}
                </span>
              )}
              {isCoPayExempt && (
                <span className="bg-accent/10 px-2 py-0.5 rounded border border-accent/30 text-xs font-semibold text-accent">
                  100% FREE · NO CO-PAY
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Right: stats + actions */}
        <div className="flex flex-wrap items-center justify-end gap-x-6 gap-y-3 max-w-full">
          <div className="flex items-center gap-6 text-center shrink-0">
            <div>
              <p className="text-2xl font-bold text-ink">
                {selectedRider?.totalTrips ?? tripsTotal ?? trips.length ?? 0}
              </p>
              <p className="text-xs text-ink-4 mt-0.5">Completed trips</p>
            </div>
            {selectedRider?.totalAmount != null && (
              <div>
                <p className="text-2xl font-bold text-primary">
                  {formatRiderCurrency(selectedRider.totalAmount)}
                </p>
                <p className="text-xs text-ink-4 mt-0.5">Completed-trip spend</p>
              </div>
            )}
            {calculateAge(selectedRider?.dateOfBirth) !== null ? (
              <div>
                <p className="text-2xl font-bold text-primary">
                  {calculateAge(selectedRider?.dateOfBirth)} yrs
                </p>
                <p className="text-xs text-ink-4 mt-0.5">Age</p>
              </div>
            ) : selectedRider?.mobility ? (
              <div>
                <p className="text-lg font-bold text-primary">{selectedRider.mobility}</p>
                <p className="text-xs text-ink-4 mt-0.5">Mobility</p>
              </div>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center justify-end gap-2">
            <Button
              variant="outline"
              icon={Phone}
              className="h-9 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={!selectedRider?.phone}
              title={selectedRider?.phone || "No phone number"}
              onClick={() => {
                if (selectedRider?.phone) window.location.href = `tel:${selectedRider.phone}`;
              }}
            >
              Call
            </Button>
            <Button
              variant="outline"
              icon={Mail}
              className="h-9 text-sm disabled:opacity-50 disabled:cursor-not-allowed"
              disabled={!selectedRider?.email}
              title={selectedRider?.email || "No email"}
              onClick={() => {
                if (selectedRider?.email) window.location.href = `mailto:${selectedRider.email}`;
              }}
            >
              Email
            </Button>
            {onToggleCoPayExempt && (
              <Button
                variant={isCoPayExempt ? "primary" : "outline"}
                icon={BadgeDollarSign}
                className="h-9 text-sm"
                onClick={onToggleCoPayExempt}
                disabled={coPayToggleLoading}
                title={
                  isCoPayExempt
                    ? "Rider rides free. Click to charge the normal co-pay again."
                    : "Make this rider 100% free: no co-pay and no card needed."
                }
              >
                {coPayToggleLoading
                  ? "Updating…"
                  : isCoPayExempt
                    ? "Remove 100% free"
                    : "Make 100% free"}
              </Button>
            )}
            {onToggleBan && (
              <Button
                variant={isBanned ? "primary" : "outline"}
                icon={Ban}
                className={`h-9 text-sm ${isBanned ? "" : "text-urgent border-urgent/30 hover:bg-urgent hover:text-white"}`}
                onClick={onToggleBan}
                disabled={banToggleLoading}
              >
                {banToggleLoading ? "Updating…" : isBanned ? "Unban rider" : "Ban rider"}
              </Button>
            )}
            {role === "admin" && (
              <Button variant="primary" className="h-9 text-sm" onClick={onEditRider}>
                Edit Rider
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* ── UNDERLINE TABS ───────────────────────── */}
      <div className="flex items-center gap-6 border-b border-line-2 mb-6">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setProfileTab(tab.id as any)}
            className={`flex items-center gap-2 pb-3 text-sm font-medium transition-colors border-b-2 -mb-px ${
              profileTab === tab.id
                ? "border-primary text-primary"
                : "border-transparent text-ink-4 hover:text-ink"
            }`}
          >
            <tab.icon size={14} />
            {tab.label}
          </button>
        ))}
      </div>

      {/* ── OVERVIEW ─────────────────────────────── */}
      {profileTab === "overview" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-5">
          {detailLoading ? (
            <div className="lg:col-span-5 flex items-center justify-center py-16 text-sm text-ink-4 gap-2">
              <Loader2 size={18} className="animate-spin text-primary" />
              Loading rider details…
            </div>
          ) : null}

          {(selectedRider?.totalRiderAmount != null ||
            selectedRider?.totalOrganizationAmount != null ||
            selectedRider?.totalAmount != null) && (
            <div className="lg:col-span-5 w-full bg-white border border-line-2 rounded-2xl p-6">
              <h3 className="text-base font-bold text-ink mb-1">Trip spend summary</h3>
              <p className="text-xs text-ink-4 mb-4">
                Completed trips only; cancelled, rejected and open bookings are not counted.
                {selectedRider?.paidRiderAmount != null &&
                  ` Copay collected (all paid bookings): ${formatRiderCurrency(selectedRider.paidRiderAmount)}.`}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 w-full">
                <div className="rounded-xl bg-bg border border-line-2 p-4 w-full">
                  <p className="text-xs text-ink-4 mb-1">Passenger copay total</p>
                  <p className="text-lg font-bold text-ink">
                    {formatRiderCurrency(selectedRider?.totalRiderAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-bg border border-line-2 p-4 w-full">
                  <p className="text-xs text-ink-4 mb-1">Organization total</p>
                  <p className="text-lg font-bold text-ink">
                    {formatRiderCurrency(selectedRider?.totalOrganizationAmount)}
                  </p>
                </div>
                <div className="rounded-xl bg-primary/5 border border-primary/15 p-4 w-full">
                  <p className="text-xs text-ink-4 mb-1">Combined total</p>
                  <p className="text-lg font-bold text-primary">
                    {formatRiderCurrency(selectedRider?.totalAmount)}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* LEFT — Contact & Mobility (3 cols) */}
          <div
            className={`${selectedRider?.defaultPickup || selectedRider?.defaultDropoff ? "lg:col-span-3" : "lg:col-span-5"} bg-white border border-line-2 rounded-xl p-6 ${detailLoading ? "opacity-60 pointer-events-none" : ""}`}
          >
            <h3 className="text-base font-bold text-ink mb-5">Contact & account</h3>

            {/* Email full width */}
            <div className="pb-4 border-b border-line-2">
              <p className="text-xs text-ink-4 mb-0.5">Email</p>
              {selectedRider?.email ? (
                <a
                  href={`mailto:${selectedRider.email}`}
                  className="text-sm font-medium text-primary hover:underline break-all"
                >
                  {selectedRider.email}
                </a>
              ) : (
                <p className="text-sm font-medium text-ink">—</p>
              )}
            </div>

            {/* 2-col */}
            <div className="grid grid-cols-2 gap-x-6 pt-4">
              <div className="pb-4 border-b border-line-2">
                <p className="text-xs text-ink-4 mb-0.5">Phone</p>
                {selectedRider?.phone ? (
                  <div className="flex items-center gap-2">
                    <a
                      href={`tel:${selectedRider.phone}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      {selectedRider.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() => onCopyPhone(selectedRider.phone)}
                      className="text-ink-4 hover:text-primary transition-colors"
                      title="Copy phone number"
                    >
                      {copiedPhone ? (
                        <ShieldCheck size={13} className="text-accent" />
                      ) : (
                        <Copy size={13} />
                      )}
                    </button>
                  </div>
                ) : (
                  <p className="text-sm font-medium text-ink">—</p>
                )}
              </div>
              <div className="pb-4 border-b border-line-2">
                <p className="text-xs text-ink-4 mb-0.5">Date of Birth</p>
                <p className="text-sm font-medium text-ink">
                  {displayDob(selectedRider?.dateOfBirth) ||
                    formatShortDate(selectedRider?.dateOfBirth) ||
                    "—"}
                  {calculateAge(selectedRider?.dateOfBirth) !== null && (
                    <span className="text-xs text-ink-4 ml-1.5 font-normal">
                      ({calculateAge(selectedRider?.dateOfBirth)} yrs)
                    </span>
                  )}
                </p>
              </div>
              <div className="pt-4 border-b border-line-2 pb-4">
                <p className="text-xs text-ink-4 mb-0.5">Funding Source</p>
                <p className="text-sm font-medium text-ink">
                  {/* Never the database id (QA-02 Rev4). The selected Funding
                      Source's own name, not its linked billing payer's. */}
                  {selectedRider?.county ||
                    (selectedRider?.countyId ? "Unknown funding source" : "None (private pay)")}
                </p>
              </div>
              <div className="pt-4 border-b border-line-2 pb-4">
                <p className="text-xs text-ink-4 mb-0.5">Auth ID</p>
                <p className="text-sm font-medium text-ink">
                  {selectedRider?.authorizationId || selectedRider?.authId || "—"}
                </p>
              </div>
              <div className="pt-4 border-b border-line-2 pb-4">
                <p className="text-xs text-ink-4 mb-0.5">Verified</p>
                <p className="text-sm font-medium text-ink">
                  {selectedRider?.verified ? "Yes" : "No"}
                </p>
              </div>
              <div className="pt-4 border-b border-line-2 pb-4">
                {/* Program approval is the approved passenger record, not the
                    account's Active/Verified state or the driver application
                    status (QA-02 Rev4). */}
                <p className="text-xs text-ink-4 mb-0.5">Program eligibility</p>
                {selectedRider?.eligibility?.length ? (
                  selectedRider.eligibility.map((e: any) => (
                    <p key={e._id} className="text-sm font-medium text-ink">
                      {e.fundingSource} · {e.authorizationId} ·{" "}
                      <span
                        className={
                          e.status === "active" ? "text-accent capitalize" : "text-urgent capitalize"
                        }
                      >
                        {String(e.status).replace(/_/g, " ")}
                      </span>
                    </p>
                  ))
                ) : (
                  <p className="text-sm font-medium text-ink-3">
                    {selectedRider?.eligibility ? "Not linked to an approved record" : "—"}
                  </p>
                )}
              </div>
              <div className="pt-4">
                <p className="text-xs text-ink-4 mb-0.5">Member since</p>
                <p className="text-sm font-medium text-ink">
                  {formatShortDate(selectedRider?.joinedDate || selectedRider?.createdAt) || "—"}
                </p>
              </div>
              <div className="pt-4">
                <p className="text-xs text-ink-4 mb-0.5">Last updated</p>
                <p className="text-sm font-medium text-ink">
                  {formatShortDate(selectedRider?.updatedAt) || "—"}
                </p>
              </div>
            </div>

            {/* Emergency contact */}
            {(selectedRider?.emergencyContact?.name || selectedRider?.emergencyContact?.phone) && (
              <div className="mt-5 pt-5 border-t border-line-2">
                <h3 className="text-base font-bold text-ink mb-4">Emergency contact</h3>
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-primary-light flex items-center justify-center text-primary text-sm font-bold shrink-0">
                    {(selectedRider?.emergencyContact?.name || "EC")
                      .split(" ")
                      .map((n: string) => n[0])
                      .join("")}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm font-semibold text-ink">
                      {selectedRider?.emergencyContact?.name || "—"}
                    </p>
                    <p className="text-xs text-ink-4">
                      {selectedRider?.emergencyContact?.relation || "—"}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-ink-4">
                    <Phone size={14} />
                    <span className="font-medium text-ink">
                      {selectedRider?.emergencyContact?.phone || "—"}
                    </span>
                    <button
                      onClick={() => onCopyPhone(selectedRider?.emergencyContact?.phone || "")}
                      className="text-ink-4 hover:text-primary transition-colors"
                    >
                      {copiedPhone ? (
                        <ShieldCheck size={14} className="text-accent" />
                      ) : (
                        <Copy size={14} />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT — Locations (2 cols) */}
          {(selectedRider?.defaultPickup || selectedRider?.defaultDropoff) && (
            <div className="lg:col-span-2 space-y-4">
              <div className="bg-white border border-line-2 rounded-2xl p-6">
                <h3 className="text-base font-bold text-ink mb-4">Default locations</h3>
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-bg border border-line-2 flex items-center justify-center shrink-0 mt-0.5">
                      <MapPin size={15} className="text-ink-4" />
                    </div>
                    <div>
                      <p className="text-xs text-ink-4 mb-0.5">Home / Pickup</p>
                      <p className="text-sm font-medium text-ink">
                        {selectedRider?.defaultPickup || "—"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/5 border border-primary/15 flex items-center justify-center shrink-0 mt-0.5">
                      <Activity size={15} className="text-primary" />
                    </div>
                    <div>
                      <p className="text-xs text-ink-4 mb-0.5">Primary Facility</p>
                      <p className="text-sm font-medium text-ink">
                        {selectedRider?.defaultDropoff || "—"}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {!detailLoading && (
            <div className="lg:col-span-5">
              <PersonNotificationsSection userId={selectedRider?._id || selectedRider?.id} />
            </div>
          )}
        </div>
      )}

      {/* ── TRIP HISTORY TAB ─────────────────────── */}
      {profileTab === "trips" && (
        <div className="bg-white border border-line-2 rounded-2xl overflow-hidden   duration-300 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead className="bg-bg/80 border-b border-line-2">
                <tr>
                  {["Trip ID", "Date & Time", "Type", "Route", "View map", "Status"].map((h) => (
                    <th key={h} className="px-4 py-3 type-th whitespace-nowrap">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {tripsLoading ? (
                  <tr>
                    <td colSpan={6} className="text-center py-16 text-sm text-ink-4">
                      <Loader2 size={20} className="mx-auto mb-2 animate-spin text-primary" />
                      Loading trip history
                    </td>
                  </tr>
                ) : trips.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-16 text-sm text-ink-4">
                      No trip history
                    </td>
                  </tr>
                ) : (
                  trips.map((trip: any) => (
                    <tr key={trip.id} className="align-middle hover:bg-bg/40 transition-colors">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-flex rounded-md bg-bg px-2 py-1 font-mono text-xs font-medium text-ink-3">
                          {formatTripId(trip.id)}
                        </span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-xs font-medium text-ink">
                          {formatShortDate(trip.serviceDate || trip.scheduledTime) || "—"}
                        </p>
                        <p className="text-xs text-ink-4">
                          {(formatTime(trip.pickupTime) || formatWallClock(trip.scheduledTime)) || "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <p className="text-xs font-medium text-ink">
                          {tripTypeLabel(trip.tripType || trip.type || "")}
                        </p>
                        {trip.isRecurring && (
                          <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-primary-light px-2 py-0.5 text-xs font-semibold text-primary">
                            <Repeat size={9} /> Recurring
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <TripRouteRow trip={trip} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <TripRouteMapsLink {...tripRouteMapsProps(trip)} />
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          dot
                          variant={
                            TRIP_STATUS_VARIANT[
                              String(trip.rawStatus || trip.status || "").toLowerCase()
                            ] ?? "neutral"
                          }
                          className="capitalize whitespace-nowrap"
                        >
                          {String(trip.rawStatus || trip.status || "").replace(/[-_]/g, " ")}
                        </Badge>
                        {(() => {
                          // Why it was cancelled / declined / marked no-show.
                          const raw = String(trip.rawStatus || trip.status || "").toLowerCase();
                          const reason =
                            raw === "cancelled"
                              ? trip.cancellationReason
                              : raw === "no-show" || raw === "no_show"
                                ? trip.noShowReason
                                : "";
                          return reason ? (
                            <p
                              className="mt-1 max-w-[220px] text-xs text-ink-4 line-clamp-2"
                              title={reason}
                            >
                              Reason: {reason}
                            </p>
                          ) : null;
                        })()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          {onTripsPageChange && (tripsTotal ?? 0) > 0 && (
            <Pagination
              currentPage={tripsPage}
              totalPages={tripsTotalPages}
              totalItems={tripsTotal ?? trips.length}
              itemsPerPage={tripsPerPage}
              onPageChange={onTripsPageChange}
            />
          )}
        </div>
      )}
    </div>
  );
};
