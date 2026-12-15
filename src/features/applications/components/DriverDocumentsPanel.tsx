import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  History,
  ImageIcon,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/shared/components/ui";
import { env, getAuthToken } from "@/config/env";
import {
  useGetDriverDocumentsQuery,
  useReviewDriverDocumentMutation,
  type IDocumentFile,
  type IDriverDocument,
  type IRequirement,
  type ReviewDecision,
} from "@/redux/api/driverDocumentsApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";

/**
 * QA-13: every driver document on its own, by category, with its own
 * Approve / Reject / Request replacement and the review history.
 */

const STATUS_CFG: Record<IDriverDocument["status"], { label: string; color: string }> = {
  pending: { label: "Waiting review", color: "text-warning bg-warning/10" },
  approved: { label: "Approved", color: "text-accent bg-accent/10" },
  rejected: { label: "Rejected", color: "text-urgent bg-urgent/10" },
  replacement_requested: { label: "Replacement requested", color: "text-primary bg-primary/10" },
};

const PROBLEM_TEXT: Record<IRequirement["problem"], string> = {
  missing: "not uploaded",
  waiting_review: "waiting review",
  rejected: "rejected",
  replacement_requested: "replacement requested",
  expired: "expired",
};

const SIDE_LABEL: Record<IDocumentFile["side"], string> = { front: "Front", back: "Back", file: "File" };

const ACTION_LABEL: Record<string, string> = {
  uploaded: "Uploaded",
  replaced: "Replaced",
  approved: "Approved",
  rejected: "Rejected",
  replacement_requested: "Replacement requested",
  reminder: "Expiry reminder sent",
  migrated: "Moved from the old upload list",
};

const NOTE_MAX = 1000;

/** MM/DD/YYYY h:mm AM (the client's date format). */
const usDateTime = (value?: string) => {
  if (!value) return "";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleString("en-US", {
    month: "2-digit",
    day: "2-digit",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
};

/** Files need the sign-in token, so they are fetched, not linked. */
const fileUrl = (file: IDocumentFile) => `${env.apiBaseUrl}${file.url.replace(/^\/api\/v1/, "")}`;

const FileViewer = ({ file, onClose }: { file: IDocumentFile; onClose: () => void }) => {
  const [objectUrl, setObjectUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let revoked = false;
    let url: string | null = null;
    const token = getAuthToken();
    fetch(fileUrl(file), {
      headers: token ? { Authorization: `Bearer ${token.replace(/^Bearer /, "")}` } : {},
    })
      .then((res) => (res.ok ? res.blob() : Promise.reject(new Error(String(res.status)))))
      .then((blob) => {
        if (revoked) return;
        url = URL.createObjectURL(blob);
        setObjectUrl(url);
      })
      .catch(() => !revoked && setFailed(true));
    return () => {
      revoked = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  const isPdf = file.mimeType === "application/pdf";
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-line-2 shadow-lg w-full max-w-2xl mx-4 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-line-2">
          <div className="flex items-center gap-2 min-w-0">
            {isPdf ? <FileText size={15} className="text-ink-4" /> : <ImageIcon size={15} className="text-ink-4" />}
            <span className="text-sm font-semibold text-ink truncate">{file.originalName}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-ink-4 hover:bg-bg transition-colors"
          >
            <X size={15} />
          </button>
        </div>
        <div className="bg-bg flex items-center justify-center p-4 min-h-64">
          {failed ? (
            <p className="text-xs text-urgent">The file could not be opened.</p>
          ) : !objectUrl ? (
            <p className="text-xs text-ink-4">Loading…</p>
          ) : isPdf ? (
            <iframe title={file.originalName} src={objectUrl} className="w-full h-[70vh] rounded-lg bg-white" />
          ) : (
            <img src={objectUrl} alt={file.originalName} className="max-h-[70vh] w-auto rounded-lg object-contain" />
          )}
        </div>
      </div>
    </div>
  );
};

const Detail = ({ label, value }: { label: string; value?: string }) => (
  <div>
    <p className="text-xs text-ink-4 mb-0.5">{label}</p>
    <p className="text-xs font-semibold text-ink break-all">{value?.trim() ? value : "—"}</p>
  </div>
);

const DocumentRow = ({
  doc,
  driverId,
  onView,
  onDone,
}: {
  doc: IDriverDocument;
  driverId: string;
  onView: (file: IDocumentFile) => void;
  onDone: (msg: string, ok: boolean) => void;
}) => {
  const [mode, setMode] = useState<Exclude<ReviewDecision, "approved"> | null>(null);
  const [reason, setReason] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [review, { isLoading }] = useReviewDriverDocumentMutation();
  const sc = STATUS_CFG[doc.status];

  const send = async (decision: ReviewDecision) => {
    try {
      await review({ id: doc._id, driverId, decision, reason: decision === "approved" ? undefined : reason.trim() }).unwrap();
      setMode(null);
      setReason("");
      onDone(
        decision === "approved"
          ? `${doc.categoryName} approved`
          : decision === "rejected"
            ? `${doc.categoryName} rejected; the driver was told`
            : `Replacement of ${doc.categoryName} requested; the driver was told`,
        decision === "approved",
      );
    } catch (error) {
      onDone(apiErrorMessage(error, "Could not save the review"), false);
    }
  };

  return (
    <div className={`rounded-xl border px-4 py-3 ${doc.superseded ? "border-line-2 bg-bg/60 opacity-70" : "border-line-2 bg-white"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-ink">{doc.categoryName}</p>
          <p className="text-xs text-ink-4">
            Uploaded {usDateTime(doc.createdAt)}
            {doc.superseded ? " · replaced by a newer upload" : ""}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {doc.expired && !doc.superseded ? (
            <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold text-urgent bg-urgent/10">
              <AlertTriangle size={12} /> Expired
            </span>
          ) : null}
          <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-semibold ${sc.color}`}>{sc.label}</span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {doc.expirationDateText ? <Detail label="Expires" value={doc.expirationDateText} /> : null}
        {doc.licenseNumber ? <Detail label="License number" value={doc.licenseNumber} /> : null}
        {doc.issuingState ? <Detail label="Issuing state" value={doc.issuingState} /> : null}
        {doc.licenseClass ? <Detail label="License class" value={doc.licenseClass} /> : null}
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {doc.files.map((file) => (
          <button
            key={file.side}
            type="button"
            onClick={() => onView(file)}
            className="flex items-center gap-1.5 rounded-lg border border-line-2 px-2.5 py-1.5 text-xs font-semibold text-ink-3 hover:border-primary/40 hover:text-primary transition-colors"
          >
            <Eye size={13} /> {SIDE_LABEL[file.side]}
          </button>
        ))}
      </div>

      {doc.reviewNote && doc.status !== "approved" ? (
        <p className="mt-2 text-xs text-ink-3 break-words">Reason: {doc.reviewNote}</p>
      ) : null}

      {!doc.superseded && mode ? (
        <div className="mt-3">
          <label htmlFor={`doc-reason-${doc._id}`} className="mb-1 block text-xs font-semibold text-ink-3">
            {mode === "rejected" ? "Reason for rejection (sent to the driver)" : "What the driver must upload again (sent to the driver)"}
          </label>
          <textarea
            id={`doc-reason-${doc._id}`}
            autoFocus
            rows={2}
            maxLength={NOTE_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full resize-none rounded-lg border border-line-2 px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
          />
          <div className="mt-2 flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMode(null);
                setReason("");
              }}
              className="text-xs font-semibold text-ink-3 hover:text-ink"
            >
              Cancel
            </button>
            <div className="flex-1" />
            <Button
              variant={mode === "rejected" ? "danger" : "primary"}
              className="h-8 text-xs"
              disabled={isLoading || !reason.trim()}
              onClick={() => void send(mode)}
            >
              {mode === "rejected" ? "Reject document" : "Request replacement"}
            </Button>
          </div>
        </div>
      ) : !doc.superseded ? (
        <div className="mt-3 flex flex-wrap items-center gap-3">
          {doc.status !== "rejected" ? (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => setMode("rejected")}
              className="flex items-center gap-1 text-xs font-semibold text-urgent hover:opacity-75 disabled:opacity-40"
            >
              <XCircle size={14} /> Reject
            </button>
          ) : null}
          {doc.status !== "replacement_requested" ? (
            <button
              type="button"
              disabled={isLoading}
              onClick={() => setMode("replacement_requested")}
              className="flex items-center gap-1 text-xs font-semibold text-primary hover:opacity-75 disabled:opacity-40"
            >
              <RefreshCw size={14} /> Request replacement
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="flex items-center gap-1 text-xs font-semibold text-ink-3 hover:text-ink"
          >
            <History size={14} /> History
          </button>
          <div className="flex-1" />
          {doc.status !== "approved" ? (
            <Button variant="primary" icon={CheckCircle2} className="h-8 text-xs" disabled={isLoading} onClick={() => void send("approved")}>
              Approve
            </Button>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setShowHistory((v) => !v)}
          className="mt-2 flex items-center gap-1 text-xs font-semibold text-ink-3 hover:text-ink"
        >
          <History size={14} /> History
        </button>
      )}

      {showHistory ? (
        <ul className="mt-2 space-y-1 border-t border-line-2 pt-2">
          {(doc.history ?? []).map((entry, i) => (
            <li key={i} className="text-xs text-ink-3">
              <span className="font-semibold text-ink">{ACTION_LABEL[entry.action] ?? entry.action}</span>
              {entry.role ? ` · ${entry.role}` : ""} · {usDateTime(entry.at)}
              {entry.note ? ` · ${entry.note}` : ""}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

export const DriverDocumentsPanel = ({
  driverId,
  onMessage,
}: {
  driverId: string;
  onMessage?: (msg: string, ok: boolean) => void;
}) => {
  const { data, isLoading, isError, error } = useGetDriverDocumentsQuery(driverId, { skip: !driverId });
  const [viewing, setViewing] = useState<IDocumentFile | null>(null);
  const [showReplaced, setShowReplaced] = useState(false);
  const overview = data?.data;
  const [inline, setInline] = useState<{ msg: string; ok: boolean } | null>(null);
  const notify = onMessage ?? ((msg: string, ok: boolean) => setInline({ msg, ok }));

  if (isLoading) {
    return <p className="text-xs text-ink-4 py-4">Loading documents…</p>;
  }
  if (isError || !overview) {
    return <p className="text-xs text-urgent py-4">{apiErrorMessage(error, "Could not load documents")}</p>;
  }

  const current = overview.documents.filter((doc) => !doc.superseded);
  const replaced = overview.documents.filter((doc) => doc.superseded);
  const categoryKeys = new Set(overview.categories.map((c) => c.key));
  // Categories in their configured order, then documents of removed ones.
  const groups = [
    ...overview.categories.filter((c) => !c.archived || current.some((d) => d.categoryKey === c.key)),
  ];
  const orphan = current.filter((doc) => !categoryKeys.has(doc.categoryKey));

  return (
    <>
      {viewing ? <FileViewer file={viewing} onClose={() => setViewing(null)} /> : null}
      {inline ? (
        <p className={`mb-3 text-xs font-semibold ${inline.ok ? "text-accent" : "text-urgent"}`}>{inline.msg}</p>
      ) : null}

      {overview.unmet.length ? (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-warning/25 bg-warning/5 px-3 py-2.5">
          <AlertTriangle size={14} className="mt-0.5 shrink-0 text-warning" />
          <p className="text-xs text-ink-3">
            <span className="font-semibold text-ink">Required before approval: </span>
            {overview.unmet.map((req) => `${req.name} (${PROBLEM_TEXT[req.problem]})`).join(", ")}
            {!overview.policy.requireForActivation ? " · not enforced yet (policy off)" : ""}
          </p>
        </div>
      ) : null}

      <div className="space-y-3">
        {groups.map((category) => {
          const docs = current.filter((doc) => doc.categoryKey === category.key);
          if (!docs.length) {
            return (
              <div key={category._id} className="flex items-center justify-between rounded-xl border border-dashed border-line-2 px-4 py-3">
                <p className="text-sm font-semibold text-ink-3">{category.name}</p>
                <span className={`text-xs font-semibold ${category.required ? "text-urgent" : "text-ink-4"}`}>
                  {category.required ? "Required · not uploaded" : "Not uploaded"}
                </span>
              </div>
            );
          }
          return docs.map((doc) => (
            <DocumentRow key={doc._id} doc={doc} driverId={driverId} onView={setViewing} onDone={notify} />
          ));
        })}
        {orphan.map((doc) => (
          <DocumentRow key={doc._id} doc={doc} driverId={driverId} onView={setViewing} onDone={notify} />
        ))}
      </div>

      {replaced.length ? (
        <div className="mt-3">
          <button
            type="button"
            onClick={() => setShowReplaced((v) => !v)}
            className="text-xs font-semibold text-ink-3 hover:text-ink"
          >
            {showReplaced ? "Hide" : "Show"} replaced uploads ({replaced.length})
          </button>
          {showReplaced ? (
            <div className="mt-2 space-y-2">
              {replaced.map((doc) => (
                <DocumentRow key={doc._id} doc={doc} driverId={driverId} onView={setViewing} onDone={notify} />
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
    </>
  );
};
