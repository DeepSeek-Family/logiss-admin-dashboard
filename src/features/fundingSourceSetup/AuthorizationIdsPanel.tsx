import { useState, type KeyboardEvent } from "react";
import { KeyRound, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Pagination } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import {
  type IFundingAuthorization,
  useAddFundingAuthorizationsMutation,
  useDeleteFundingAuthorizationMutation,
  useGetFundingAuthorizationsQuery,
} from "@/redux/api/fundingSourcesApi";

/** Same rule as the server: letters, digits and - _ . / (2–64 chars). */
const AUTHORIZATION_CODE_PATTERN = /^[A-Z0-9][A-Z0-9\-_./]{1,63}$/;
const PAGE_SIZE = 10;

const riderName = (rider: IFundingAuthorization["assignedUserId"]) =>
  rider
    ? [rider.firstName, rider.middleName, rider.lastName].filter(Boolean).join(" ") ||
      rider.email ||
      "a rider"
    : "";

type AuthorizationIdsPanelProps = {
  /** Saved funding source. Without it, IDs are kept here and sent on save. */
  fundingSourceId?: string;
  pendingCodes: string[];
  onPendingCodesChange: (codes: string[]) => void;
};

/**
 * Authorization IDs riders can sign up with. One input: type an ID, press
 * Add (or Enter). Each ID in the list has its own remove button.
 */
export const AuthorizationIdsPanel = ({
  fundingSourceId,
  pendingCodes,
  onPendingCodesChange,
}: AuthorizationIdsPanelProps) => {
  const [codeInput, setCodeInput] = useState("");
  const [inputError, setInputError] = useState("");
  const [addAuthorizations, { isLoading: isAdding }] = useAddFundingAuthorizationsMutation();

  const handleAdd = async () => {
    const code = codeInput.trim().toUpperCase();
    if (!code) return;
    if (!AUTHORIZATION_CODE_PATTERN.test(code)) {
      setInputError("Use 2–64 letters, numbers or - _ . /");
      return;
    }

    if (!fundingSourceId) {
      if (pendingCodes.includes(code)) {
        setInputError(`${code} is already added`);
        return;
      }
      onPendingCodesChange([...pendingCodes, code]);
      setCodeInput("");
      return;
    }

    try {
      const result = await addAuthorizations({ fundingSourceId, codes: [code] }).unwrap();
      if (!result.added) {
        setInputError(`${code} is already added`);
        return;
      }
      toast.success(`${code} added`);
      setCodeInput("");
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not add authorization ID"));
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    void handleAdd();
  };

  return (
    <div className="space-y-3 rounded-xl border border-line-2 p-4">
      <div>
        <div className="flex items-center gap-2">
          <KeyRound size={16} className="text-primary" />
          <h3 className="text-sm font-semibold text-ink">Authorization IDs</h3>
        </div>
        <p className="mt-1 text-xs text-ink-4">
          Riders can sign up only with an ID from this list.
        </p>
      </div>

      <div>
        <div className="flex gap-2">
          <input
            className="h-10 w-full rounded-xl border border-line-2 bg-white px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
            value={codeInput}
            onChange={(event) => {
              setCodeInput(event.target.value);
              setInputError("");
            }}
            onKeyDown={handleKeyDown}
            placeholder="Enter authorization ID"
            aria-label="Authorization ID"
            aria-invalid={Boolean(inputError)}
          />
          <Button
            type="button"
            icon={Plus}
            onClick={() => void handleAdd()}
            disabled={isAdding || !codeInput.trim()}
            className="h-10 shrink-0"
          >
            Add
          </Button>
        </div>
        {inputError && <p className="mt-1 text-xs text-urgent">{inputError}</p>}
      </div>

      {fundingSourceId ? (
        <SavedAuthorizationIds fundingSourceId={fundingSourceId} />
      ) : (
        <AuthorizationIdList
          rows={pendingCodes.map((code) => ({ key: code, code }))}
          onRemove={(row) => onPendingCodesChange(pendingCodes.filter((c) => c !== row.code))}
        />
      )}
    </div>
  );
};

/** IDs already saved on the funding source, read from the server page by page. */
const SavedAuthorizationIds = ({ fundingSourceId }: { fundingSourceId: string }) => {
  const [page, setPage] = useState(1);
  const { data, isFetching } = useGetFundingAuthorizationsQuery({
    fundingSourceId,
    page,
    limit: PAGE_SIZE,
  });
  const [deleteAuthorization] = useDeleteFundingAuthorizationMutation();
  const [removingId, setRemovingId] = useState("");

  const remove = async (row: AuthorizationIdRow) => {
    setRemovingId(row.key);
    try {
      await deleteAuthorization({ fundingSourceId, authorizationId: row.key }).unwrap();
      toast.success(`${row.code} removed`);
      // Step back when the last ID on this page was removed.
      if ((data?.items.length ?? 0) === 1 && page > 1) setPage(page - 1);
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not remove authorization ID"));
    } finally {
      setRemovingId("");
    }
  };

  const rows = (data?.items ?? []).map((item) => ({
    key: item._id,
    code: item.code,
    usedBy: riderName(item.assignedUserId),
  }));
  const total = data?.pagination.total ?? 0;

  return (
    <>
      <AuthorizationIdList
        rows={rows}
        onRemove={remove}
        removingKey={removingId}
        emptyText={isFetching ? "Loading…" : undefined}
      />
      {total > PAGE_SIZE && (
        <Pagination
          currentPage={page}
          totalPages={data?.pagination.totalPage ?? 1}
          totalItems={total}
          itemsPerPage={PAGE_SIZE}
          onPageChange={setPage}
        />
      )}
    </>
  );
};

type AuthorizationIdRow = { key: string; code: string; usedBy?: string };

const AuthorizationIdList = ({
  rows,
  onRemove,
  removingKey,
  emptyText = "No authorization IDs added yet",
}: {
  rows: AuthorizationIdRow[];
  onRemove: (row: AuthorizationIdRow) => void;
  removingKey?: string;
  emptyText?: string;
}) => {
  if (!rows.length) {
    return <p className="py-2 text-center text-xs text-ink-4">{emptyText}</p>;
  }
  return (
    <ul className="divide-y divide-line-2 rounded-xl border border-line-2">
      {rows.map((row) => (
        <li key={row.key} className="flex items-center justify-between gap-3 px-3 py-2">
          <div className="min-w-0">
            <p className="truncate font-mono text-sm font-semibold text-ink">{row.code}</p>
            {row.usedBy && <p className="text-xs text-ink-4">Used by {row.usedBy}</p>}
          </div>
          <button
            type="button"
            onClick={() => onRemove(row)}
            disabled={removingKey === row.key}
            aria-label={`Remove ${row.code}`}
            className="rounded-lg p-1.5 text-ink-4 hover:bg-urgent-light hover:text-urgent disabled:opacity-50"
          >
            <X size={16} />
          </button>
        </li>
      ))}
    </ul>
  );
};
