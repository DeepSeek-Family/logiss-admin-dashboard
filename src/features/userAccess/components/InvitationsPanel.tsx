import { useState } from "react";
import { Loader2, MailX } from "lucide-react";
import toast from "react-hot-toast";
import { Card, Badge, ConfirmationModal, EmptyState, QueryFeedback } from "@/shared/components/ui";
import {
  useGetInviteLogsQuery,
  useRevokeDispatcherInviteMutation,
  type InviteLogRow,
  type InviteStatus,
} from "@/redux/api/inviteApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";

const STATUS_LABEL: Record<InviteStatus, string> = {
  queued: "Sending",
  sent: "Sent",
  failed: "Not delivered",
  accepted: "Accepted",
  revoked: "Revoked",
  superseded: "Replaced",
  expired: "Expired",
};

const STATUS_VARIANT: Record<InviteStatus, "accent" | "neutral" | "urgent" | "primary"> = {
  queued: "primary",
  sent: "primary",
  failed: "urgent",
  accepted: "accent",
  revoked: "neutral",
  superseded: "neutral",
  expired: "neutral",
};

const FILTERS: { value: InviteStatus | ""; label: string }[] = [
  { value: "", label: "All" },
  { value: "sent", label: "Open" },
  { value: "failed", label: "Not delivered" },
  { value: "accepted", label: "Accepted" },
  { value: "expired", label: "Expired" },
  { value: "revoked", label: "Revoked" },
];

const when = (iso?: string) =>
  iso
    ? new Date(iso).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "—";

/**
 * Phase 3 invitation audit: every set-password link sent (who sent it, to
 * whom, role, data access, when) and what became of it. Open dashboard
 * invitations can be revoked; the link then stops working.
 */
export const InvitationsPanel = () => {
  const [status, setStatus] = useState<InviteStatus | "">("");
  const [page, setPage] = useState(1);
  const { data, isLoading, isFetching, isError, error, refetch } = useGetInviteLogsQuery({
    status,
    page,
    limit: 20,
  });
  const [revoke, { isLoading: revoking }] = useRevokeDispatcherInviteMutation();
  const [target, setTarget] = useState<InviteLogRow | null>(null);
  const rows = data?.data ?? [];
  const meta = data?.pagination ?? data?.meta;

  const confirmRevoke = async () => {
    if (!target) return;
    try {
      await revoke(target.user).unwrap();
      toast.success(`Invitation to ${target.email} revoked`);
      setTarget(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to revoke invitation"));
    }
  };

  if (isError) {
    return (
      <QueryFeedback
        title="Could not load invitations"
        message={apiErrorMessage(error, "Unable to fetch invitations.")}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {FILTERS.map((f) => (
          <button
            key={f.label}
            type="button"
            onClick={() => {
              setStatus(f.value);
              setPage(1);
            }}
            className={`text-xs font-semibold px-3 py-1.5 rounded-lg border transition-colors ${
              status === f.value
                ? "bg-primary text-white border-primary"
                : "bg-bg text-ink-3 border-line hover:text-ink"
            }`}
          >
            {f.label}
          </button>
        ))}
        {isFetching && <Loader2 size={16} className="animate-spin text-ink-4 self-center" />}
      </div>

      {isLoading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="w-8 h-8 text-primary animate-spin" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          icon={MailX}
          title="No invitations"
          description="Invitations sent from here are listed with their status."
        />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr className="bg-bg border-b border-line-2 text-xs font-semibold text-ink-4">
                  <th className="px-6 py-3">User</th>
                  <th className="px-6 py-3">Role &amp; data</th>
                  <th className="px-6 py-3">Sent by</th>
                  <th className="px-6 py-3">Sent</th>
                  <th className="px-6 py-3">Status</th>
                  <th className="px-6 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {rows.map((row) => (
                  <tr key={row._id} className="text-sm">
                    <td className="px-6 py-4">
                      <p className="font-semibold text-ink break-all">{row.email}</p>
                      <p className="text-xs text-ink-4 capitalize">
                        {row.kind === "dashboard" ? "Dashboard" : row.kind}
                      </p>
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-ink-2">{row.roleLabel || "—"}</p>
                      {row.dataScopeLabel && (
                        <p className="text-xs text-ink-4">{row.dataScopeLabel}</p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <p className="text-ink-2 break-all">{row.sentByEmail || "System"}</p>
                    </td>
                    <td className="px-6 py-4 text-xs text-ink-3 whitespace-nowrap">
                      <p>{when(row.createdAt)}</p>
                      <p className="text-ink-4">ends {when(row.expiresAt)}</p>
                    </td>
                    <td className="px-6 py-4">
                      <Badge variant={STATUS_VARIANT[row.status]} className="font-semibold">
                        {STATUS_LABEL[row.status]}
                      </Badge>
                      {row.status === "failed" && row.statusReason && (
                        <p className="text-xs text-ink-4 mt-1">{row.statusReason}</p>
                      )}
                      {row.status === "accepted" && (
                        <p className="text-xs text-ink-4 mt-1">{when(row.acceptedAt)}</p>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right">
                      {row.kind === "dashboard" &&
                        (row.status === "sent" || row.status === "queued") && (
                          <button
                            type="button"
                            onClick={() => setTarget(row)}
                            className="text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs whitespace-nowrap bg-urgent/10 text-urgent border-urgent/30 hover:bg-urgent hover:text-white"
                          >
                            Revoke
                          </button>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta && meta.totalPage > 1 && (
            <div className="flex items-center justify-between px-6 py-3 border-t border-line-2 text-xs text-ink-3">
              <span>
                Page {meta.page} of {meta.totalPage} · {meta.total} invitations
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                  className="px-3 py-1 rounded-lg border border-line disabled:opacity-40"
                >
                  Previous
                </button>
                <button
                  type="button"
                  disabled={page >= meta.totalPage}
                  onClick={() => setPage((p) => p + 1)}
                  className="px-3 py-1 rounded-lg border border-line disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </Card>
      )}

      <ConfirmationModal
        isOpen={Boolean(target)}
        title="Revoke invitation?"
        message={
          target
            ? `The link sent to ${target.email} stops working now. The account stays; you can send a new invitation later.`
            : ""
        }
        confirmText="Revoke invitation"
        variant="urgent"
        isLoading={revoking}
        onConfirm={confirmRevoke}
        onClose={() => !revoking && setTarget(null)}
      />
    </div>
  );
};
