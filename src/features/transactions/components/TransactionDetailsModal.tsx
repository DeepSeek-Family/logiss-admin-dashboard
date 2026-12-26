import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { X } from "lucide-react";
import { Badge, Button } from "@/shared/components/ui";
import { formatTripId, money } from "@/utils/helpers";
import { formatInstantWithZone } from "@/utils/tripStamp";
import { useCanAction } from "@/features/userAccess/useAccessScope";
import type { MappedPayment } from "../utils/helpers";

const Row = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="grid grid-cols-[130px_minmax(0,1fr)] gap-3 py-2.5">
    <dt className="text-xs text-ink-4">{label}</dt>
    <dd className="text-sm font-medium text-ink break-words">{children}</dd>
  </div>
);

/** One payment, read-only. */
export const TransactionDetailsModal = ({
  txn,
  statusVariant,
  testMode,
  onClose,
}: {
  txn: MappedPayment;
  statusVariant: string;
  testMode: boolean;
  onClose: () => void;
}) => {
  const canOpenTrip = useCanAction()("/bookings", "view");
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="fixed inset-0 z-[100] flex items-center justify-center bg-ink/50 p-4">
      <div className="absolute inset-0" onClick={onClose} aria-hidden />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-title"
        className="relative flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-white shadow-lg"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line-2 px-6 py-4">
          <div>
            <h2 id="transaction-title" className="text-lg font-semibold text-ink">
              {txn.shortId}
            </h2>
            <p className="mt-0.5 text-xs text-ink-4">
              Payment details{testMode ? " · test payment, no real money" : ""}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-1.5 text-ink-4 hover:bg-bg hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>
        <dl className="divide-y divide-line-2 overflow-y-auto px-6 py-2">
          <Row label="Amount">{money(txn.amount)}</Row>
          <Row label="Status">
            <Badge dot variant={statusVariant as never} className="capitalize">
              {txn.status}
            </Badge>
          </Row>
          {txn.failureReason && <Row label="Why it failed">{txn.failureReason}</Row>}
          <Row label="Trip">
            {txn.tripId ? (
              <>
                {canOpenTrip ? (
                  <Link
                    to={`/bookings?bookingId=${txn.tripId}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    {formatTripId(txn.tripId)}
                  </Link>
                ) : (
                  formatTripId(txn.tripId)
                )}
                <span className="block font-mono text-xs font-normal text-ink-4">{txn.tripId}</span>
              </>
            ) : (
              "Not linked to a trip"
            )}
          </Row>
          <Row label="Processor number">
            {txn.txnNumber ? <span className="font-mono text-xs">{txn.txnNumber}</span> : "None"}
          </Row>
          <Row label="Rider">
            {txn.rider.name}
            {txn.rider.email && (
              <span className="block text-xs font-normal text-ink-3">{txn.rider.email}</span>
            )}
            {txn.rider.contact && (
              <span className="block text-xs font-normal text-ink-3">{txn.rider.contact}</span>
            )}
          </Row>
          <Row label="Created">{formatInstantWithZone(txn.createdAt) || "—"}</Row>
          <Row label="Last change">{formatInstantWithZone(txn.date) || "—"}</Row>
        </dl>
        <div className="flex justify-end border-t border-line-2 px-6 py-4">
          <Button type="button" variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
};
