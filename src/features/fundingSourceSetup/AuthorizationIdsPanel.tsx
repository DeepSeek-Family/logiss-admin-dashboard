import { useState } from "react";
import { Ban, KeyRound, Plus, RotateCcw, Trash2, X } from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button, Pagination } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import {
  type FundingAuthorizationStatus,
  type IFundingAuthorization,
  useAddFundingAuthorizationsMutation,
  useDeleteFundingAuthorizationMutation,
  useGetFundingAuthorizationsQuery,
  useUpdateFundingAuthorizationMutation,
} from "@/redux/api/fundingSourcesApi";

/** Same rule as the server: letters, digits and - _ . / (2–64 chars). */
const AUTHORIZATION_CODE_PATTERN = /^[A-Z0-9][A-Z0-9\-_./]{1,63}$/;

const fieldClass =
  "h-10 w-full rounded-xl border border-line-2 bg-white px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10";

/** Splits pasted text (commas, spaces, new lines) into unique, upper-cased codes. */
export const parseAuthorizationCodes = (text: string) => {
  const valid = new Set<string>();
  const invalid = new Set<string>();
  for (const raw of text.split(/[\s,;]+/)) {
    const code = raw.trim().toUpperCase();
    if (!code) continue;
    if (AUTHORIZATION_CODE_PATTERN.test(code)) valid.add(code);
    else invalid.add(code);
  }
  return { valid: [...valid], invalid: [...invalid] };
};

const STATUS_BADGE: Record<FundingAuthorizationStatus, { label: string; variant: string }> = {
  active: { label: "Active", variant: "primary" },
  used: { label: "Used", variant: "accent" },
  revoked: { label: "Revoked", variant: "urgent" },
};

const riderName = (rider: IFundingAuthorization["assignedUserId"]) =>
  rider
    ? [rider.firstName, rider.middleName, rider.lastName].filter(Boolean).join(" ") ||
      rider.email ||
      "Rider"
    : "—";

const formatDate = (value?: string | null) =>
  value ? new Date(value).toLocaleDateString() : "—";

type AuthorizationIdsPanelProps = {
  /** Saved funding source. Without it, codes are queued and sent on save. */
  fundingSourceId?: string;
  pendingCodes: string[];
  onPendingCodesChange: (codes: string[]) => void;
};

export const AuthorizationIdsPanel = ({
  fundingSourceId,
  pendingCodes,
  onPendingCodesChange,
}: AuthorizationIdsPanelProps) => {
  const [codeInput, setCodeInput] = useState("");
  const [addAuthorizations, { isLoading: isAdding }] = useAddFundingAuthorizationsMutation();

  const handleAdd = async () => {
    const { valid, invalid } = parseAuthorizationCodes(codeInput);
    if (invalid.length) {
      toast.error(`Invalid ID(s): ${invalid.slice(0, 5).join(", ")}${invalid.length > 5 ? "…" : ""}`);
    }
    if (!valid.length) return;

    if (!fundingSourceId) {
      onPendingCodesChange([...new Set([...pendingCodes, ...valid])]);
      setCodeInput("");
      return;
    }

    try {
      const result = await addAuthorizations({ fundingSourceId, codes: valid }).unwrap();
      const skipped = result.duplicates.length + result.invalid.length;
      toast.success(
        `${result.added} authorization ID(s) added${skipped ? `, ${skipped} skipped (already listed or invalid)` : ""}`,
      );
      setCodeInput("");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not add authorization IDs"));
    }
  };

  return (
    <div className="space-y-4 rounded-xl border border-line-2 p-4">
      <div className="flex items-center gap-2">
        <KeyRound size={16} className="text-primary" />
        <h3 className="text-sm font-semibold text-ink">Authorization IDs</h3>
      </div>
      <p className="text-xs text-ink-4">
        Riders must enter one of these IDs when they sign up for this funding source.
        Each ID can be used by one rider only. Paste many at once, separated by commas,
        spaces or new lines.
      </p>

      <div className="flex flex-col gap-2 md:flex-row md:items-start">
        <textarea
          className={`${fieldClass} h-20 py-2.5`}
          value={codeInput}
          onChange={(event) => setCodeInput(event.target.value)}
          placeholder={"AUTH-1001, AUTH-1002\nAUTH-1003"}
          aria-label="Authorization IDs to add"
        />
        <Button
          type="button"
          icon={Plus}
          onClick={handleAdd}
          disabled={isAdding || !codeInput.trim()}
          className="md:w-32"
        >
          {isAdding ? "Adding…" : "Add"}
        </Button>
      </div>

      {!fundingSourceId && pendingCodes.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-ink-3">
            {pendingCodes.length} ID(s) will be saved with this funding source
          </p>
          <div className="flex flex-wrap gap-2">
            {pendingCodes.map((code) => (
              <span
                key={code}
                className="inline-flex items-center gap-1 rounded-md border border-line-2 bg-bg px-2 py-1 text-xs font-semibold text-ink-2"
              >
                {code}
                <button
                  type="button"
                  aria-label={`Remove ${code}`}
                  onClick={() => onPendingCodesChange(pendingCodes.filter((c) => c !== code))}
                  className="text-ink-4 hover:text-urgent"
                >
                  <X size={12} />
                </button>
              </span>
            ))}
          </div>
        </div>
      )}

      {fundingSourceId && <AuthorizationIdTable fundingSourceId={fundingSourceId} />}
    </div>
  );
};

const AuthorizationIdTable = ({ fundingSourceId }: { fundingSourceId: string }) => {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<FundingAuthorizationStatus | "">("");
  const { data, isFetching } = useGetFundingAuthorizationsQuery({
    fundingSourceId,
    page,
    limit: pageSize,
    search,
    status: statusFilter,
  });
  const [updateAuthorization] = useUpdateFundingAuthorizationMutation();
  const [deleteAuthorization] = useDeleteFundingAuthorizationMutation();

  const summary = data?.summary;
  const rows = data?.items ?? [];

  const setStatus = async (row: IFundingAuthorization, status: "active" | "revoked") => {
    try {
      await updateAuthorization({
        fundingSourceId,
        authorizationId: row._id,
        body: { status },
      }).unwrap();
      toast.success(status === "revoked" ? `${row.code} revoked` : `${row.code} re-activated`);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not update authorization ID"));
    }
  };

  const remove = async (row: IFundingAuthorization) => {
    if (!window.confirm(`Delete authorization ID ${row.code}?`)) return;
    try {
      await deleteAuthorization({ fundingSourceId, authorizationId: row._id }).unwrap();
      toast.success(`${row.code} deleted`);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not delete authorization ID"));
    }
  };

  return (
    <div className="space-y-3">
      {summary && (
        <div className="flex flex-wrap gap-2">
          <Badge variant="neutral">Total {summary.total}</Badge>
          <Badge variant="primary">Active {summary.active}</Badge>
          <Badge variant="accent">Used {summary.used}</Badge>
          <Badge variant="urgent">Revoked {summary.revoked}</Badge>
        </div>
      )}

      <div className="flex flex-col gap-2 md:flex-row">
        <input
          className={fieldClass}
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
          placeholder="Search by ID"
          aria-label="Search authorization IDs"
        />
        <select
          className={`${fieldClass} md:w-44`}
          value={statusFilter}
          onChange={(event) => {
            setStatusFilter(event.target.value as FundingAuthorizationStatus | "");
            setPage(1);
          }}
          aria-label="Filter by status"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="used">Used</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-line-2">
        <table className="w-full text-left text-sm">
          <thead className="bg-bg text-xs uppercase text-ink-4">
            <tr>
              <th className="px-3 py-2">ID</th>
              <th className="px-3 py-2">Status</th>
              <th className="px-3 py-2">Rider</th>
              <th className="px-3 py-2">Used on</th>
              <th className="px-3 py-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const badge = STATUS_BADGE[row.status];
              return (
                <tr key={row._id} className="border-t border-line-2">
                  <td className="px-3 py-2 font-mono text-xs font-semibold">{row.code}</td>
                  <td className="px-3 py-2">
                    <Badge variant={badge.variant}>{badge.label}</Badge>
                  </td>
                  <td className="px-3 py-2 text-ink-2">{riderName(row.assignedUserId)}</td>
                  <td className="px-3 py-2 text-ink-3">{formatDate(row.usedAt)}</td>
                  <td className="px-3 py-2">
                    <div className="flex justify-end gap-1">
                      {row.status === "revoked" ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          icon={RotateCcw}
                          onClick={() => setStatus(row, "active")}
                        >
                          Activate
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          icon={Ban}
                          onClick={() => setStatus(row, "revoked")}
                        >
                          Revoke
                        </Button>
                      )}
                      {!row.assignedUserId && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          icon={Trash2}
                          onClick={() => remove(row)}
                          aria-label={`Delete ${row.code}`}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-sm text-ink-4">
                  {isFetching ? "Loading…" : "No authorization IDs yet"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {(data?.pagination.total ?? 0) > pageSize && (
        <Pagination
          currentPage={page}
          totalPages={data?.pagination.totalPage ?? 1}
          totalItems={data?.pagination.total ?? 0}
          itemsPerPage={pageSize}
          onPageChange={setPage}
          onItemsPerPageChange={(size) => {
            setPageSize(size);
            setPage(1);
          }}
        />
      )}
    </div>
  );
};
