import { useState } from "react";
import { AlertTriangle, Clock, X } from "lucide-react";
import { Card, Button } from "@/shared/components/ui";
import { useGetCancelPreviewQuery } from "@/redux/api/bookingApi";
import { money } from "@/utils/helpers";

interface CancelTripModalProps {
  onClose: () => void;
  onConfirm: (reason: string) => void;
  /** Bulk cancel: how many trips are selected. */
  count?: number;
  freeCancelHours?: number;
  lateCancelCharge?: number;
  noShowCharge?: number;
  /** Single cancel: the trip, so the dialog can show its actual fee. */
  bookingId?: string;
}

export const CancelTripModal = ({
  onClose,
  onConfirm,
  count = 1,
  freeCancelHours = 2,
  lateCancelCharge = 0,
  noShowCharge = 0,
  bookingId,
}: CancelTripModalProps) => {
  const [reason, setReason] = useState("Rider Request");
  // QA 2026-12-19: the server's own calculation (same as the cancel uses).
  const { data: preview, isFetching: previewLoading } = useGetCancelPreviewQuery(bookingId ?? "", {
    skip: !bookingId || count > 1,
  });
  const fee = preview ? (reason === "No Show" ? preview.noShow : preview.cancel) : null;
  const reasons = [
    {
      id: "Rider Request",
      label: "Rider Requested Cancellation",
      sub: "Rider called to cancel due to personal reasons or schedule change.",
    },
    {
      id: "No Driver",
      label: "No Driver Available",
      sub: "Could not find a compatible driver for this time/route.",
    },
    {
      id: "Vehicle Issue",
      label: "Vehicle / Technical Issue",
      sub: "Assigned vehicle breakdown or system-related error.",
    },
    {
      id: "No Show",
      label: "Rider No-Show",
      sub: "Driver reached pickup point but rider was not present.",
    },
    {
      id: "Admin Error",
      label: "Administrative / Duplicate",
      sub: "Incorrect data entry or duplicate booking found.",
    },
  ];

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center p-6">
      <div
        className="absolute inset-0 bg-ink/60 backdrop-blur-md   duration-300"
        onClick={onClose}
      />
      <Card className="relative w-full max-w-2xl overflow-hidden   duration-200 shadow-lg border-line-2">
        <div className="flex items-center justify-between p-6 border-b border-line-2 bg-white">
          <div className="flex items-center gap-4">
            <div className="w-10 h-10 bg-urgent-light rounded-xl flex items-center justify-center border border-urgent/10">
              <AlertTriangle size={20} className="text-urgent" />
            </div>
            <div>
              <h2 className="text-xl font-semibold text-ink leading-none">
                {count > 1 ? `Cancel ${count} Bookings` : "Cancel Booking"}
              </h2>
              <p className="text-xs text-ink-3 mt-1 font-medium">
                Please select the official reason for this cancellation.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-bg rounded-lg text-ink-4 transition-colors"
          >
            <X size={20} />
          </button>
        </div>
        <div className="p-5 bg-white grid grid-cols-1 md:grid-cols-2 gap-4">
          {reasons.map((r) => (
            <label
              key={r.id}
              className={`flex items-start gap-4 p-4 rounded-2xl border-2 transition-colors cursor-pointer ${reason === r.id ? "border-urgent bg-urgent-light/20 shadow-sm" : "border-line-2 hover:border-line"}`}
            >
              <div
                className={`w-5 h-5 rounded-full border-2 flex items-center justify-center mt-0.5 shrink-0 ${reason === r.id ? "border-urgent" : "border-line-2"}`}
              >
                {reason === r.id && <div className="w-2.5 h-2.5 rounded-full bg-urgent" />}
              </div>
              <div className="flex-1">
                <p className="text-sm font-medium text-ink">{r.label}</p>
                <p className="text-xs font-medium text-ink-3 leading-tight mt-0.5">{r.sub}</p>
              </div>
              <input
                type="radio"
                className="hidden"
                name="reason"
                checked={reason === r.id}
                onChange={() => setReason(r.id)}
              />
            </label>
          ))}
        </div>
        <div className="p-6 bg-bg/50 border-t border-line-2 flex items-center justify-between">
          <div className="flex items-center gap-2 text-primary">
            <Clock size={16} />
            <span className="text-xs font-medium">
              {previewLoading
                ? "Checking the fee…"
                : fee
                  ? fee.totalPrice > 0
                    ? `${reason === "No Show" ? "No-show" : "Cancellation"} fee: ${money(fee.totalPrice)} (passenger ${money(fee.passengerCoPay)} / payer ${money(fee.organizationContribution)})`
                    : reason === "No Show"
                      ? "No no-show fee for this trip"
                      : `No fee: ${fee.hoursBeforePickup ?? "?"}h before pickup (free ${fee.freeWindowHours ?? freeCancelHours}h+ ahead)`
                  : `Free if cancelled ${freeCancelHours}h+ before pickup`}
            </span>
          </div>
          <div className="flex gap-3">
            <Button variant="ghost" onClick={onClose}>
              Keep Booking
            </Button>
            {/* The full reason text (as shown), not the short option id. */}
            <Button
              variant="danger"
              onClick={() => onConfirm(reasons.find((r) => r.id === reason)?.label ?? reason)}
            >
              {count > 1 ? `Cancel ${count} Bookings` : "Confirm Cancellation"}
            </Button>
          </div>
        </div>
      </Card>
    </div>
  );
};
