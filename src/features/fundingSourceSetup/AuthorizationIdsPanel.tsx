import { useState, type ChangeEvent, type KeyboardEvent } from "react";
import { Download, FileSpreadsheet, KeyRound, Loader2, Plus, X } from "lucide-react";
import toast from "react-hot-toast";
import { Button, Pagination } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { checkUploadFile } from "@/shared/utils/fileSecurity";
import {
  type IFundingAuthorization,
  useAddFundingAuthorizationsMutation,
  useDeleteFundingAuthorizationMutation,
  useGetFundingAuthorizationsQuery,
} from "@/redux/api/fundingSourcesApi";
import {
  AUTHORIZATION_CODE_PATTERN,
  AUTHORIZATION_ID_COLUMN,
  downloadAuthorizationIdTemplate,
  readAuthorizationIdsFile,
} from "./authorizationIdsFile";

const PAGE_SIZE = 10;
/** Server accepts at most 5000 IDs per request. */
const UPLOAD_BATCH_SIZE = 5000;

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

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

  const [isImporting, setIsImporting] = useState(false);

  /** Excel / CSV with an "Authorization ID" column → add every ID in it. */
  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.target;
    const file = input.files?.[0];
    input.value = ""; // allow picking the same file again
    if (!file) return;

    const securityError = await checkUploadFile(file, "spreadsheet");
    if (securityError) {
      toast.error(securityError);
      return;
    }

    setIsImporting(true);
    setInputError("");
    try {
      const { codes, invalid, duplicatesInFile } = await readAuthorizationIdsFile(file);
      if (!codes.length) {
        toast.error(
          invalid.length
            ? `No valid IDs in ${file.name} (${plural(invalid.length, "invalid value")})`
            : `No IDs found under "${AUTHORIZATION_ID_COLUMN}" in ${file.name}`,
        );
        return;
      }

      let added = 0;
      let alreadyThere = duplicatesInFile;
      let rejected = invalid.length;

      if (!fundingSourceId) {
        const existing = new Set(pendingCodes);
        const fresh = codes.filter((code) => !existing.has(code));
        alreadyThere += codes.length - fresh.length;
        added = fresh.length;
        onPendingCodesChange([...pendingCodes, ...fresh]);
      } else {
        for (let i = 0; i < codes.length; i += UPLOAD_BATCH_SIZE) {
          const result = await addAuthorizations({
            fundingSourceId,
            codes: codes.slice(i, i + UPLOAD_BATCH_SIZE),
          }).unwrap();
          added += result.added;
          alreadyThere += result.duplicates.length;
          rejected += result.invalid.length;
        }
      }

      const skipped = [
        alreadyThere ? `${alreadyThere} already added` : "",
        rejected ? `${rejected} invalid` : "",
      ]
        .filter(Boolean)
        .join(", ");
      const message = `${plural(added, "authorization ID")} added from ${file.name}${skipped ? ` · skipped ${skipped}` : ""}`;
      if (added) toast.success(message);
      else toast(message);
      if (invalid.length) {
        setInputError(
          `Invalid in file: ${invalid.slice(0, 5).join(", ")}${invalid.length > 5 ? ` and ${invalid.length - 5} more` : ""}`,
        );
      }
    } catch (error) {
      toast.error(
        error instanceof Error && error.message
          ? error.message
          : apiErrorMessage(error, "Could not import authorization IDs"),
      );
    } finally {
      setIsImporting(false);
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
          <label
            className={`inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-line-2 bg-white px-3 text-sm font-medium text-ink hover:border-primary hover:text-primary ${isImporting ? "pointer-events-none opacity-60" : ""}`}
            title={`Excel or CSV with an "${AUTHORIZATION_ID_COLUMN}" column`}
          >
            {isImporting ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <FileSpreadsheet size={16} />
            )}
            {isImporting ? "Importing…" : "Upload Excel"}
            <input
              type="file"
              accept=".xlsx,.xls,.csv"
              className="sr-only"
              disabled={isImporting}
              onChange={(event) => void handleFile(event)}
            />
          </label>
        </div>
        {inputError && <p className="mt-1 text-xs text-urgent">{inputError}</p>}
        <p className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-ink-4">
          Excel / CSV needs a column named <strong className="text-ink-3">{AUTHORIZATION_ID_COLUMN}</strong>.
          <button
            type="button"
            onClick={() => void downloadAuthorizationIdTemplate()}
            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
          >
            <Download size={12} />
            Download template
          </button>
        </p>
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
