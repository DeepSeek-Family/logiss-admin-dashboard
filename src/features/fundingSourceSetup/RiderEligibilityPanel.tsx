import { useEffect, useMemo, useRef, useState } from "react";
import {
  Ban,
  Download,
  History,
  Link2,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  ShieldOff,
  Unlink,
  Upload,
  X,
} from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button, Pagination, UsDateInput } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { formatUsDate, formatUsDateTime } from "@/utils/helpers";
import {
  type EffectiveEligibilityStatus,
  type EligibilityAction,
  type IEligibilityImportResult,
  type IEligibilityInput,
  type IEligibilityMismatch,
  type IRiderEligibility,
  useChangeRiderEligibilityStatusMutation,
  useGetReconcileCandidatesQuery,
  useLinkRiderToEligibilityMutation,
  useCreateRiderEligibilityMutation,
  useGetRiderEligibilityHistoryQuery,
  useGetRiderEligibilityQuery,
  useImportRiderEligibilityMutation,
  useUpdateRiderEligibilityMutation,
} from "@/redux/api/riderEligibilityApi";

const input =
  "mt-1.5 h-10 w-full rounded-xl border border-line-2 bg-white px-3 text-sm text-ink outline-none focus:border-primary focus:ring-2 focus:ring-primary/10";

const STATUS_BADGE: Record<EffectiveEligibilityStatus, { label: string; variant: string }> = {
  active: { label: "Active", variant: "accent" },
  suspended: { label: "Suspended", variant: "warning" },
  revoked: { label: "Revoked", variant: "urgent" },
  expired: { label: "Expired", variant: "neutral" },
  not_yet_valid: { label: "Not yet valid", variant: "primary-light" },
};

const ACTION_COPY: Record<EligibilityAction, { title: string; verb: string; needsReason: boolean }> = {
  suspend: { title: "Suspend eligibility", verb: "Suspend", needsReason: true },
  revoke: { title: "Revoke eligibility", verb: "Revoke", needsReason: true },
  reactivate: { title: "Reactivate eligibility", verb: "Reactivate", needsReason: false },
  expire: { title: "Mark as expired", verb: "Mark expired", needsReason: true },
  unlink: { title: "Unlink rider account", verb: "Unlink", needsReason: true },
};

const TEMPLATE_CSV =
  "Authorization ID,First Name,Last Name,Date of Birth,Phone,Email,Address,Status,Start Date,End Date,Notes\r\n" +
  "DEMO-00001,Jane,Doe,03/04/1950,(804) 555-0100,jane@example.com,123 Main St Chester VA,Active,01/01/2026,12/31/2026,\r\n";

const downloadTemplate = () => {
  const url = URL.createObjectURL(new Blob([TEMPLATE_CSV], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "approved-passenger-list-template.csv";
  a.click();
  URL.revokeObjectURL(url);
};

const fullName = (r: { firstName?: string; lastName?: string }) =>
  [r.firstName, r.lastName].filter(Boolean).join(" ") || "—";

function Modal({
  title,
  onClose,
  children,
  wide = false,
  busy = false,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
  busy?: boolean;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !busy && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onClose]);
  return (
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-ink/45" onClick={() => !busy && onClose()} />
      <div
        role="dialog"
        aria-modal="true"
        className={`relative z-10 max-h-[90vh] w-full overflow-y-auto rounded-xl border border-line bg-white p-6 shadow-lg ${wide ? "max-w-3xl" : "max-w-lg"}`}
      >
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          className="absolute right-4 top-4 rounded-lg p-1.5 text-ink-4 transition-colors hover:bg-bg hover:text-ink disabled:opacity-50"
          aria-label="Close"
        >
          <X size={18} />
        </button>
        <h3 className="pr-8 text-base font-semibold text-ink">{title}</h3>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

function RecordForm({
  initial,
  busy,
  onCancel,
  onSave,
}: {
  initial?: IRiderEligibility;
  busy: boolean;
  onCancel: () => void;
  onSave: (body: IEligibilityInput) => void;
}) {
  const [f, setF] = useState<IEligibilityInput>({
    authorizationId: initial?.authorizationId ?? "",
    firstName: initial?.firstName ?? "",
    lastName: initial?.lastName ?? "",
    dateOfBirth: initial?.dateOfBirth ?? "",
    phone: initial?.phone ?? "",
    email: initial?.email ?? "",
    address: initial?.address ?? "",
    validFrom: initial?.validFrom ?? "",
    validTo: initial?.validTo ?? "",
    notes: initial?.notes ?? "",
  });
  const set = (k: keyof IEligibilityInput, v: string) => setF((p) => ({ ...p, [k]: v }));
  const canSave = Boolean(f.authorizationId?.trim() && f.lastName?.trim());
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (canSave) onSave(f);
      }}
      className="grid gap-4 md:grid-cols-2"
    >
      <label className="block text-sm font-medium">
        Authorization ID *
        <input className={input} value={f.authorizationId} onChange={(e) => set("authorizationId", e.target.value)} maxLength={100} />
      </label>
      <label className="block text-sm font-medium">
        Date of birth
        <UsDateInput className={input} value={f.dateOfBirth ?? ""} onChange={(v) => set("dateOfBirth", v)} />
      </label>
      <label className="block text-sm font-medium">
        First name
        <input className={input} value={f.firstName} onChange={(e) => set("firstName", e.target.value)} maxLength={100} />
      </label>
      <label className="block text-sm font-medium">
        Last name *
        <input className={input} value={f.lastName} onChange={(e) => set("lastName", e.target.value)} maxLength={100} />
      </label>
      <label className="block text-sm font-medium">
        Phone
        <input className={input} value={f.phone} onChange={(e) => set("phone", e.target.value)} maxLength={40} />
      </label>
      <label className="block text-sm font-medium">
        Email
        <input className={input} type="email" value={f.email} onChange={(e) => set("email", e.target.value)} maxLength={200} />
      </label>
      <label className="block text-sm font-medium md:col-span-2">
        Address
        <input className={input} value={f.address} onChange={(e) => set("address", e.target.value)} maxLength={300} />
      </label>
      <label className="block text-sm font-medium">
        Start date
        <UsDateInput className={input} value={f.validFrom ?? ""} onChange={(v) => set("validFrom", v)} />
      </label>
      <label className="block text-sm font-medium">
        End date
        <UsDateInput className={input} value={f.validTo ?? ""} onChange={(v) => set("validTo", v)} />
      </label>
      <label className="block text-sm font-medium md:col-span-2">
        Notes
        <textarea className={`${input} h-20 py-2.5`} value={f.notes} onChange={(e) => set("notes", e.target.value)} maxLength={1000} />
      </label>
      <div className="flex justify-end gap-2.5 border-t border-line-2 pt-4 md:col-span-2">
        <Button type="button" variant="outline" size="sm" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" size="sm" disabled={busy || !canSave}>
          {busy ? <Loader2 size={14} className="animate-spin" /> : null}
          Save
        </Button>
      </div>
    </form>
  );
}

function HistoryList({ id }: { id: string }) {
  const { data, isLoading } = useGetRiderEligibilityHistoryQuery(id);
  if (isLoading) return <Loader2 size={18} className="animate-spin text-ink-4" />;
  const rows = data?.data ?? [];
  if (!rows.length) return <p className="text-sm text-ink-4">No history yet.</p>;
  return (
    <ul className="space-y-3">
      {rows.map((h, i) => (
        <li key={i} className="rounded-xl border border-line-2 px-3 py-2.5 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium capitalize text-ink">
              {h.action}
              {h.from || h.to ? ` (${[h.from, h.to].filter(Boolean).join(" → ")})` : ""}
            </span>
            <span className="text-xs text-ink-4">{formatUsDateTime(h.at)}</span>
          </div>
          <div className="mt-1 text-xs text-ink-4">
            {h.by ? `${fullName(h.by)}${h.by.role ? ` · ${h.by.role}` : ""}` : "System"}
            {h.reason ? ` — ${h.reason}` : ""}
          </div>
        </li>
      ))}
    </ul>
  );
}

function ImportDialog({ countyId, onClose }: { countyId: string; onClose: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<IEligibilityImportResult | null>(null);
  const [done, setDone] = useState<IEligibilityImportResult | null>(null);
  const [run, { isLoading }] = useImportRiderEligibilityMutation();
  const fileRef = useRef<HTMLInputElement>(null);

  const send = async (commit: boolean) => {
    if (!file) return;
    try {
      const res = await run({ countyId, file, commit }).unwrap();
      if (commit) {
        setDone(res.data);
        toast.success("Approved passenger list imported");
      } else setPreview(res.data);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not read the file"));
    }
  };

  const result = done ?? preview;
  const errorRows = result?.rows.filter((r) => r.action === "error") ?? [];
  const saving = (result?.summary.create ?? 0) + (result?.summary.update ?? 0);

  return (
    <Modal title="Upload approved passenger list" onClose={onClose} wide busy={isLoading}>
      <div className="space-y-4">
        <p className="text-sm text-ink-3">
          Excel (.xlsx) or CSV. Required columns: <b>Authorization ID</b> and <b>Last Name</b> (or one Name
          column). Optional: First Name, Date of Birth (MM/DD/YYYY), Phone, Email, Address, Status (Active,
          Suspended, Revoked, Expired), Start Date, End Date, Notes. Uploading again updates existing IDs; blank
          cells keep the saved value.
        </p>
        <div className="flex flex-wrap items-center gap-2.5">
          <input
            ref={fileRef}
            type="file"
            accept=".xlsx,.csv"
            className="hidden"
            onChange={(e) => {
              setFile(e.target.files?.[0] ?? null);
              setPreview(null);
              setDone(null);
            }}
          />
          <Button type="button" variant="outline" size="sm" icon={Upload} onClick={() => fileRef.current?.click()} disabled={isLoading}>
            {file ? "Choose another file" : "Choose file"}
          </Button>
          <Button type="button" variant="ghost" size="sm" icon={Download} onClick={downloadTemplate}>
            Download template
          </Button>
          {file ? <span className="truncate text-sm text-ink-3">{file.name}</span> : null}
        </div>

        {result ? (
          <div className="space-y-3 rounded-xl border border-line-2 p-4">
            {result.missingColumns.length ? (
              <p className="text-sm font-medium text-urgent">
                Missing column: {result.missingColumns.join(", ")}. Found: {result.headers.join(", ") || "none"}.
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-2">
                  <Badge variant="accent">{result.summary.create} new</Badge>
                  <Badge variant="primary-light">{result.summary.update} updated</Badge>
                  <Badge>{result.summary.unchanged} unchanged</Badge>
                  <Badge variant={result.summary.error ? "urgent" : "neutral"}>{result.summary.error} with errors</Badge>
                  {done?.summary.linked ? <Badge variant="primary">{done.summary.linked} linked to existing riders</Badge> : null}
                </div>
                <p className="text-xs text-ink-4">
                  Columns used:{" "}
                  {Object.entries(result.mapped)
                    .map(([field, header]) => `${header} → ${field}`)
                    .join(", ")}
                </p>
                {errorRows.length ? (
                  <div className="max-h-56 overflow-y-auto rounded-lg border border-urgent/20">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-urgent-light text-urgent">
                        <tr>
                          <th className="px-3 py-2">Row</th>
                          <th className="px-3 py-2">Authorization ID</th>
                          <th className="px-3 py-2">Problem (row skipped)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {errorRows.map((r) => (
                          <tr key={r.row} className="border-t border-line-2">
                            <td className="px-3 py-1.5">{r.row}</td>
                            <td className="px-3 py-1.5">{r.authorizationId || "—"}</td>
                            <td className="px-3 py-1.5">{r.errors.join("; ")}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        <div className="flex justify-end gap-2.5 border-t border-line-2 pt-4">
          <Button type="button" variant="outline" size="sm" disabled={isLoading} onClick={onClose}>
            {done ? "Close" : "Cancel"}
          </Button>
          {!done ? (
            preview && !preview.missingColumns.length ? (
              <Button type="button" size="sm" disabled={isLoading || saving === 0} onClick={() => send(true)}>
                {isLoading ? <Loader2 size={14} className="animate-spin" /> : null}
                Import {saving} row{saving === 1 ? "" : "s"}
              </Button>
            ) : (
              <Button type="button" size="sm" disabled={isLoading || !file} onClick={() => send(false)}>
                {isLoading ? <Loader2 size={14} className="animate-spin" /> : null}
                Preview
              </Button>
            )
          ) : null}
        </div>
      </div>
    </Modal>
  );
}

/**
 * Funding Source → Rider eligibility: the approved passenger (referral) list.
 * Riders can only register / book funded trips with an active ID from here.
 */
const MISMATCH_LABEL: Record<IEligibilityMismatch["field"], string> = {
  authorizationId: "Authorization ID",
  lastName: "Last name",
  firstName: "First name",
  dateOfBirth: "Date of birth",
  phone: "Phone",
  email: "Email",
  fundingSource: "Funding Source",
};

const mismatchValue = (m: IEligibilityMismatch, side: "record" | "rider") => {
  const v = m[side];
  if (!v) return "—";
  if (m.field === "dateOfBirth") return formatUsDate(v);
  if (m.field === "fundingSource") return side === "record" ? "This Funding Source" : "Another Funding Source";
  return v;
};

/**
 * QA-01 (Rev4): link an approved record to an existing rider account after
 * checking it. Differences are shown, never merged; a reason is required and
 * kept in the record history and the system log. The rider keeps the
 * account, trips and payments.
 */
function LinkRiderDialog({ rec, onClose }: { rec: IRiderEligibility; onClose: () => void }) {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string>("");
  const [reason, setReason] = useState("");
  const { data, isFetching } = useGetReconcileCandidatesQuery({ id: rec._id, search: query });
  const [link, { isLoading: linking }] = useLinkRiderToEligibilityMutation();
  const candidates = data?.data?.candidates ?? [];
  const chosen = candidates.find((c) => c._id === selected);

  const confirm = async () => {
    if (!chosen) return;
    try {
      await link({ id: rec._id, userId: chosen._id, reason: reason.trim() }).unwrap();
      toast.success("Rider account linked");
      onClose();
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not link the rider account"));
    }
  };

  return (
    <Modal title={`Link rider account · ${rec.authorizationId}`} onClose={onClose} wide busy={linking}>
      <p className="text-sm text-ink-3">
        {fullName(rec)}
        {rec.dateOfBirth ? ` · DOB ${formatUsDate(rec.dateOfBirth)}` : ""}
        {rec.phone ? ` · ${rec.phone}` : ""}
        {rec.email ? ` · ${rec.email}` : ""}
      </p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          setSelected("");
          setQuery(search);
        }}
      >
        <input
          className={`${input} mt-0`}
          placeholder="Search riders by name, email, phone or Authorization ID"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Button type="submit" variant="outline" size="sm">
          Search
        </Button>
      </form>
      <p className="mt-2 text-xs text-ink-4">
        {query
          ? `Riders matching “${query}”.`
          : "Riders with the same Authorization ID, last name, email or phone."}
      </p>

      <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
        {isFetching ? (
          <div className="flex items-center gap-2 py-6 text-sm text-ink-4">
            <Loader2 size={14} className="animate-spin" /> Looking for rider accounts…
          </div>
        ) : candidates.length === 0 ? (
          <p className="py-6 text-sm text-ink-4">No rider account found. Try another search.</p>
        ) : (
          candidates.map((c) => {
            const blocked = Boolean(c.linkedToAuthorizationId);
            return (
              <label
                key={c._id}
                className={`block rounded-xl border p-3 text-sm ${
                  selected === c._id ? "border-primary bg-primary/5" : "border-line-2"
                } ${blocked ? "opacity-60" : "cursor-pointer"}`}
              >
                <div className="flex items-start gap-2.5">
                  <input
                    type="radio"
                    name="link-rider"
                    className="mt-1"
                    disabled={blocked}
                    checked={selected === c._id}
                    onChange={() => setSelected(c._id)}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium text-ink">
                      {[c.firstName, c.middleName, c.lastName].filter(Boolean).join(" ") || "—"}
                    </div>
                    <div className="text-xs text-ink-4">
                      {[
                        c.email,
                        c.contact,
                        c.dateOfBirth ? `DOB ${formatUsDate(c.dateOfBirth)}` : "",
                        c.authorizationID ? `Auth ID ${c.authorizationID}` : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </div>
                    {blocked ? (
                      <div className="mt-1 text-xs text-urgent">
                        Already linked to Authorization ID {c.linkedToAuthorizationId} of this Funding Source.
                      </div>
                    ) : c.mismatches.length ? (
                      <table className="mt-2 w-full text-xs">
                        <thead>
                          <tr className="text-ink-4">
                            <th className="text-left font-medium">Differs</th>
                            <th className="text-left font-medium">Approved record</th>
                            <th className="text-left font-medium">Rider account</th>
                          </tr>
                        </thead>
                        <tbody>
                          {c.mismatches.map((m) => (
                            <tr key={m.field} className="text-warning">
                              <td className="pr-2">{MISMATCH_LABEL[m.field]}</td>
                              <td className="pr-2">{mismatchValue(m, "record")}</td>
                              <td>{mismatchValue(m, "rider")}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ) : (
                      <div className="mt-1 text-xs text-accent">All details match.</div>
                    )}
                  </div>
                </div>
              </label>
            );
          })
        )}
      </div>

      {chosen ? (
        <>
          {chosen.mismatches.length ? (
            <p className="mt-3 rounded-xl border border-warning/30 bg-warning/5 px-3 py-2 text-xs text-ink-3">
              The details above differ. Link only after confirming eligibility with the Funding Source.
              The rider will take this Funding Source and Authorization ID {rec.authorizationId}; the
              differences and your reason stay in the history.
            </p>
          ) : null}
          <label className="mt-3 block text-sm font-medium">
            Reason / how eligibility was verified *
            <textarea
              className={`${input} h-20 py-2.5`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </label>
        </>
      ) : null}

      <div className="mt-5 flex justify-end gap-2.5 border-t border-line-2 pt-4">
        <Button type="button" variant="outline" size="sm" disabled={linking} onClick={onClose}>
          Cancel
        </Button>
        <Button
          type="button"
          size="sm"
          variant="primary"
          disabled={linking || !chosen || reason.trim().length < 3}
          onClick={confirm}
        >
          {linking ? <Loader2 size={14} className="animate-spin" /> : null}
          Link rider
        </Button>
      </div>
    </Modal>
  );
}

export function RiderEligibilityPanel({ countyId }: { countyId: string }) {
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(25);
  const [searchText, setSearchText] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [importing, setImporting] = useState(false);
  const [editing, setEditing] = useState<IRiderEligibility | "new" | null>(null);
  const [acting, setActing] = useState<{ rec: IRiderEligibility; action: EligibilityAction } | null>(null);
  const [reason, setReason] = useState("");
  const [historyOf, setHistoryOf] = useState<IRiderEligibility | null>(null);
  const [linkingRec, setLinkingRec] = useState<IRiderEligibility | null>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchText.trim());
      setPage(1);
    }, 400);
    return () => clearTimeout(t);
  }, [searchText]);

  const { data, isFetching, isError } = useGetRiderEligibilityQuery(
    { countyId, page, limit, search: search || undefined, status: status || undefined },
    { skip: !countyId },
  );
  const [createRec, { isLoading: creating }] = useCreateRiderEligibilityMutation();
  const [updateRec, { isLoading: updating }] = useUpdateRiderEligibilityMutation();
  const [changeStatus, { isLoading: changing }] = useChangeRiderEligibilityStatusMutation();

  const rows = data?.data?.rows ?? [];
  const counts = data?.data?.counts ?? {};
  const total = data?.pagination?.total ?? 0;
  const totalAll = useMemo(
    () => Object.values(counts).reduce((a, b) => a + (b ?? 0), 0),
    [counts],
  );

  const save = async (body: IEligibilityInput) => {
    try {
      if (editing === "new") {
        await createRec({ ...body, countyId }).unwrap();
        toast.success("Passenger added to the approved list");
      } else if (editing) {
        await updateRec({ id: editing._id, body }).unwrap();
        toast.success("Passenger record updated");
      }
      setEditing(null);
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not save the passenger record"));
    }
  };

  const confirmAction = async () => {
    if (!acting) return;
    try {
      await changeStatus({ id: acting.rec._id, action: acting.action, reason: reason.trim() || undefined }).unwrap();
      toast.success("Eligibility updated");
      setActing(null);
      setReason("");
    } catch (e) {
      toast.error(apiErrorMessage(e, "Could not update eligibility"));
    }
  };

  const actionsFor = (r: IRiderEligibility) => {
    const list: { action: EligibilityAction; icon: React.ElementType; label: string }[] = [];
    if (r.status === "active") {
      list.push({ action: "suspend", icon: ShieldOff, label: "Suspend" });
      list.push({ action: "revoke", icon: Ban, label: "Revoke" });
    } else {
      list.push({ action: "reactivate", icon: RotateCcw, label: "Reactivate" });
      if (r.status === "suspended") list.push({ action: "revoke", icon: Ban, label: "Revoke" });
    }
    if (r.linkedUserId) list.push({ action: "unlink", icon: Unlink, label: "Unlink account" });
    return list;
  };

  return (
    <div className="space-y-4 rounded-2xl border border-line-2 p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h4 className="text-sm font-semibold text-ink">Approved passenger list</h4>
          <p className="mt-0.5 text-xs text-ink-4">
            {totalAll} passenger{totalAll === 1 ? "" : "s"} · {counts.active ?? 0} active · {counts.suspended ?? 0} suspended ·{" "}
            {counts.revoked ?? 0} revoked · {counts.expired ?? 0} expired
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" icon={Upload} onClick={() => setImporting(true)}>
            Upload list
          </Button>
          <Button type="button" size="sm" icon={Plus} onClick={() => setEditing("new")}>
            Add passenger
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap gap-2.5">
        <input
          className={`${input} mt-0 max-w-xs`}
          placeholder="Search ID, name, email or phone"
          value={searchText}
          onChange={(e) => setSearchText(e.target.value)}
        />
        <select
          className={`${input} mt-0 max-w-[180px]`}
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(1);
          }}
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="suspended">Suspended</option>
          <option value="revoked">Revoked</option>
          <option value="expired">Expired</option>
        </select>
        {isFetching ? <Loader2 size={16} className="mt-3 animate-spin text-ink-4" /> : null}
      </div>

      {isError ? (
        <p className="text-sm text-urgent">Could not load the approved passenger list.</p>
      ) : rows.length === 0 && !isFetching ? (
        <p className="rounded-xl bg-bg px-4 py-6 text-center text-sm text-ink-4">
          {search || status
            ? "No passengers match this search."
            : "No approved passengers yet. Upload the Funding Source's referral list or add a passenger."}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-line-2">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-bg">
              <tr className="type-th text-ink-4">
                <th className="px-3 py-2.5">Authorization ID</th>
                <th className="px-3 py-2.5">Passenger</th>
                <th className="px-3 py-2.5">Date of birth</th>
                <th className="px-3 py-2.5">Valid</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5">Rider account</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const badge = STATUS_BADGE[r.effectiveStatus] ?? STATUS_BADGE.active;
                return (
                  <tr key={r._id} className="border-t border-line-2 align-top">
                    <td className="px-3 py-2.5 font-medium text-ink">{r.authorizationId}</td>
                    <td className="px-3 py-2.5">
                      <div className="text-ink">{fullName(r)}</div>
                      {r.phone || r.email ? (
                        <div className="text-xs text-ink-4">{[r.phone, r.email].filter(Boolean).join(" · ")}</div>
                      ) : null}
                    </td>
                    <td className="px-3 py-2.5 text-ink-3">{r.dateOfBirth ? formatUsDate(r.dateOfBirth) : "—"}</td>
                    <td className="px-3 py-2.5 text-xs text-ink-3">
                      {r.validFrom || r.validTo
                        ? `${r.validFrom ? formatUsDate(r.validFrom) : "…"} – ${r.validTo ? formatUsDate(r.validTo) : "…"}`
                        : "No end date"}
                    </td>
                    <td className="px-3 py-2.5">
                      <Badge variant={badge.variant}>{badge.label}</Badge>
                    </td>
                    <td className="px-3 py-2.5 text-xs text-ink-3">
                      {r.linkedUserId ? (
                        <>
                          <div className="text-ink">{fullName(r.linkedUserId)}</div>
                          <div>{r.linkedUserId.email}</div>
                        </>
                      ) : (
                        "Not registered"
                      )}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap justify-end gap-1">
                        <button
                          type="button"
                          title="Edit"
                          className="rounded-lg p-1.5 text-ink-4 hover:bg-bg hover:text-ink"
                          onClick={() => setEditing(r)}
                        >
                          <Pencil size={15} />
                        </button>
                        {actionsFor(r).map(({ action, icon: Icon, label }) => (
                          <button
                            key={action}
                            type="button"
                            title={label}
                            className="rounded-lg p-1.5 text-ink-4 hover:bg-bg hover:text-ink"
                            onClick={() => {
                              setReason("");
                              setActing({ rec: r, action });
                            }}
                          >
                            <Icon size={15} />
                          </button>
                        ))}
                        {!r.linkedUserId ? (
                          <button
                            type="button"
                            title="Link rider account"
                            className="rounded-lg p-1.5 text-ink-4 hover:bg-bg hover:text-ink"
                            onClick={() => setLinkingRec(r)}
                          >
                            <Link2 size={15} />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          title="History"
                          className="rounded-lg p-1.5 text-ink-4 hover:bg-bg hover:text-ink"
                          onClick={() => setHistoryOf(r)}
                        >
                          <History size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {total > limit ? (
            <Pagination
              currentPage={page}
              totalPages={Math.max(1, Math.ceil(total / limit))}
              totalItems={total}
              itemsPerPage={limit}
              onPageChange={setPage}
              onItemsPerPageChange={(n) => {
                setLimit(n);
                setPage(1);
              }}
            />
          ) : null}
        </div>
      )}

      {importing ? <ImportDialog countyId={countyId} onClose={() => setImporting(false)} /> : null}

      {editing ? (
        <Modal
          title={editing === "new" ? "Add approved passenger" : `Edit ${editing.authorizationId}`}
          onClose={() => setEditing(null)}
          wide
          busy={creating || updating}
        >
          <RecordForm
            initial={editing === "new" ? undefined : editing}
            busy={creating || updating}
            onCancel={() => setEditing(null)}
            onSave={save}
          />
        </Modal>
      ) : null}

      {acting ? (
        <Modal title={ACTION_COPY[acting.action].title} onClose={() => setActing(null)} busy={changing}>
          <p className="text-sm text-ink-3">
            {acting.rec.authorizationId} · {fullName(acting.rec)}
            {acting.action === "unlink"
              ? ". The rider account keeps working but loses this Funding Source until the ID is claimed again."
              : acting.action === "reactivate"
                ? ". The passenger can register and book funded trips again."
                : ". Registration and funded booking with this ID will be blocked."}
          </p>
          <label className="mt-4 block text-sm font-medium">
            Reason{ACTION_COPY[acting.action].needsReason ? " *" : " (optional)"}
            <textarea
              className={`${input} h-20 py-2.5`}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={500}
            />
          </label>
          <div className="mt-5 flex justify-end gap-2.5 border-t border-line-2 pt-4">
            <Button type="button" variant="outline" size="sm" disabled={changing} onClick={() => setActing(null)}>
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              variant={acting.action === "reactivate" ? "primary" : "danger"}
              disabled={changing || (ACTION_COPY[acting.action].needsReason && !reason.trim())}
              onClick={confirmAction}
            >
              {changing ? <Loader2 size={14} className="animate-spin" /> : null}
              {ACTION_COPY[acting.action].verb}
            </Button>
          </div>
        </Modal>
      ) : null}

      {linkingRec ? <LinkRiderDialog rec={linkingRec} onClose={() => setLinkingRec(null)} /> : null}

      {historyOf ? (
        <Modal title={`History · ${historyOf.authorizationId}`} onClose={() => setHistoryOf(null)}>
          <HistoryList id={historyOf._id} />
        </Modal>
      ) : null}
    </div>
  );
}
