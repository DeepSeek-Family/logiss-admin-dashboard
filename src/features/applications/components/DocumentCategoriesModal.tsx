import { useEffect, useState } from "react";
import { Plus, Trash2, X } from "lucide-react";
import { Button } from "@/shared/components/ui";
import {
  useArchiveDocumentCategoryMutation,
  useCreateDocumentCategoryMutation,
  useGetDocumentCategoriesQuery,
  useGetDocumentPolicyQuery,
  useUpdateDocumentCategoryMutation,
  useUpdateDocumentPolicyMutation,
  type CategoryInput,
  type IDocumentCategory,
} from "@/redux/api/driverDocumentsApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";

/**
 * QA-13 (Admin): which documents drivers upload. The Driver App builds its
 * upload list from these. Removing a category keeps uploaded documents.
 */

const Check = ({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (value: boolean) => void;
}) => (
  <label className={`flex items-center gap-1.5 text-xs ${disabled ? "text-ink-4" : "text-ink-3"}`}>
    <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    {label}
  </label>
);

const CategoryRow = ({
  category,
  onError,
}: {
  category: IDocumentCategory;
  onError: (msg: string) => void;
}) => {
  const [update, { isLoading }] = useUpdateDocumentCategoryMutation();
  const [archive, { isLoading: removing }] = useArchiveDocumentCategoryMutation();
  const isLicense = category.key === "drivers_license";

  const save = async (body: CategoryInput) => {
    try {
      await update({ id: category._id, body }).unwrap();
    } catch (error) {
      onError(apiErrorMessage(error, "Could not save the category"));
    }
  };

  const kinds = new Set(category.fileKinds);
  const toggleKind = (kind: "image" | "pdf", on: boolean) => {
    const next = new Set(kinds);
    if (on) next.add(kind);
    else next.delete(kind);
    if (!next.size) return onError("Allow at least one file type");
    void save({ fileKinds: [...next] });
  };

  return (
    <div className="rounded-xl border border-line-2 px-4 py-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-ink">{category.name}</p>
        {!category.system ? (
          <button
            type="button"
            disabled={removing}
            onClick={async () => {
              if (!window.confirm(`Remove "${category.name}"? Documents already uploaded are kept.`)) return;
              try {
                await archive(category._id).unwrap();
              } catch (error) {
                onError(apiErrorMessage(error, "Could not remove the category"));
              }
            }}
            className="flex items-center gap-1 text-xs font-semibold text-urgent hover:opacity-75 disabled:opacity-40"
          >
            <Trash2 size={13} /> Remove
          </button>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1.5">
        <Check label="Required" checked={category.required} disabled={isLicense || isLoading} onChange={(v) => void save({ required: v })} />
        <Check label="Expires" checked={category.expires} disabled={isLoading} onChange={(v) => void save({ expires: v })} />
        <Check
          label="Front and back"
          checked={category.sides === "front_back"}
          disabled={isLicense || isLoading}
          onChange={(v) => void save({ sides: v ? "front_back" : "single" })}
        />
        <Check
          label="More than one file"
          checked={category.allowMultiple}
          disabled={isLicense || isLoading}
          onChange={(v) => void save({ allowMultiple: v })}
        />
        <Check label="Photos (JPG, PNG)" checked={kinds.has("image")} disabled={isLoading} onChange={(v) => toggleKind("image", v)} />
        <Check label="PDF" checked={kinds.has("pdf")} disabled={isLoading} onChange={(v) => toggleKind("pdf", v)} />
      </div>
    </div>
  );
};

export const DocumentCategoriesModal = ({ onClose }: { onClose: () => void }) => {
  const { data, isLoading } = useGetDocumentCategoriesQuery();
  const { data: policyData } = useGetDocumentPolicyQuery();
  const [create, { isLoading: creating }] = useCreateDocumentCategoryMutation();
  const [updatePolicy, { isLoading: savingPolicy }] = useUpdateDocumentPolicyMutation();
  const [newName, setNewName] = useState("");
  const [newRequired, setNewRequired] = useState(false);
  const [newExpires, setNewExpires] = useState(true);
  const [days, setDays] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const policy = policyData?.data;

  useEffect(() => {
    if (policy) setDays(policy.reminderDays.join(", "));
  }, [policy]);

  const savePolicy = async (body: Record<string, unknown>) => {
    try {
      await updatePolicy(body).unwrap();
      setMessage(null);
    } catch (error) {
      setMessage(apiErrorMessage(error, "Could not save"));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm" onClick={onClose}>
      <div
        className="bg-white rounded-2xl border border-line-2 shadow-lg w-full max-w-2xl mx-4 max-h-[90vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-3 border-b border-line-2">
          <div>
            <p className="text-sm font-semibold text-ink">Driver document categories</p>
            <p className="text-xs text-ink-4">The Driver App shows these upload sections.</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 flex items-center justify-center rounded-lg text-ink-4 hover:bg-bg transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-3">
          {message ? <p className="text-xs font-semibold text-urgent">{message}</p> : null}
          {isLoading ? <p className="text-xs text-ink-4">Loading…</p> : null}
          {(data?.data ?? []).map((category) => (
            <CategoryRow key={category._id} category={category} onError={setMessage} />
          ))}

          <div className="rounded-xl border border-dashed border-line-2 px-4 py-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-3">Add a category</p>
            <input
              value={newName}
              maxLength={120}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. Wheelchair Securement Training"
              className="w-full rounded-lg border border-line-2 px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap items-center gap-4">
              <Check label="Required" checked={newRequired} onChange={setNewRequired} />
              <Check label="Expires" checked={newExpires} onChange={setNewExpires} />
              <div className="flex-1" />
              <Button
                variant="primary"
                icon={Plus}
                className="h-8 text-xs"
                disabled={creating || !newName.trim()}
                onClick={async () => {
                  try {
                    await create({ name: newName.trim(), required: newRequired, expires: newExpires }).unwrap();
                    setNewName("");
                    setMessage(null);
                  } catch (error) {
                    setMessage(apiErrorMessage(error, "Could not add the category"));
                  }
                }}
              >
                Add
              </Button>
            </div>
          </div>

          {policy ? (
            <div className="rounded-xl border border-line-2 px-4 py-3 space-y-3">
              <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">Rules</p>
              <Check
                label="Required documents must be approved before a driver application can be approved"
                checked={policy.requireForActivation}
                disabled={savingPolicy}
                onChange={(v) => void savePolicy({ requireForActivation: v })}
              />
              <p className="text-xs text-ink-4 -mt-2 pl-5">
                Turn on once drivers have the Driver App version with the document sections.
              </p>
              <label className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                When a required document expires:
                <select
                  value={policy.expiredAction}
                  disabled={savingPolicy}
                  onChange={(e) => void savePolicy({ expiredAction: e.target.value })}
                  className="rounded-lg border border-line-2 px-2 py-1 text-xs text-ink"
                >
                  <option value="notify_only">Remind only</option>
                  <option value="block_duty">Driver cannot go on duty until renewed</option>
                </select>
              </label>
              <label className="flex flex-wrap items-center gap-2 text-xs text-ink-3">
                Remind the driver and Admin this many days before expiry:
                <input
                  value={days}
                  onChange={(e) => setDays(e.target.value)}
                  onBlur={() => {
                    if (days !== policy.reminderDays.join(", ")) void savePolicy({ reminderDays: days });
                  }}
                  className="w-32 rounded-lg border border-line-2 px-2 py-1 text-xs text-ink"
                />
              </label>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
};
