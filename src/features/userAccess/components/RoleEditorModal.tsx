import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Loader2, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Button } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import {
  useCreateRoleMutation,
  useUpdateRoleMutation,
  type IRole,
} from "@/redux/api/rolesApi";
import {
  BOOKING_ACTIONS,
  CRUD_ACTIONS,
  PERMISSION_GROUPS,
  splitPermission,
  visiblePermissions,
  type CrudAction,
} from "../permissions";

interface RoleEditorModalProps {
  /** Edit this role; leave out to create one. */
  role?: IRole | null;
  onClose: () => void;
}

const ACTION_LABEL: Record<CrudAction, string> = {
  view: "View",
  create: "Create",
  edit: "Edit",
  delete: "Delete",
  export: "Export",
};

/** Bare pages (old page ticks) become every action, so they can be edited. */
const expand = (permissions: string[]): Set<string> => {
  const out = new Set<string>();
  for (const p of permissions) {
    const [page, action] = splitPermission(p);
    if (action) {
      out.add(p);
    } else {
      CRUD_ACTIONS.forEach((a) => out.add(`${page}:${a}`));
      if (page === "/bookings") BOOKING_ACTIONS.forEach((a) => out.add(`${page}:${a.key}`));
    }
  }
  return out;
};

const cell = (on: boolean) =>
  `w-5 h-5 rounded flex items-center justify-center border transition-colors ${
    on ? "bg-primary border-primary text-white" : "border-line-2 bg-white hover:border-primary/40"
  }`;

export const RoleEditorModal = ({ role, onClose }: RoleEditorModalProps) => {
  const [name, setName] = useState(role?.name ?? "");
  const [description, setDescription] = useState(role?.description ?? "");
  const [isActive, setIsActive] = useState(role?.isActive ?? true);
  const [selected, setSelected] = useState<Set<string>>(() => expand(role?.permissions ?? []));
  const [createRole, { isLoading: creating }] = useCreateRoleMutation();
  const [updateRole, { isLoading: updating }] = useUpdateRoleMutation();
  const saving = creating || updating;

  const pages = useMemo(() => PERMISSION_GROUPS.flatMap((g) => g.perms), []);

  const toggle = (key: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      // Any action on a page needs "view" of it.
      const [page, action] = splitPermission(key);
      if (next.has(key) && action !== "view") next.add(`${page}:view`);
      if (!next.has(key) && action === "view") {
        for (const p of [...next]) if (splitPermission(p)[0] === page) next.delete(p);
      }
      return next;
    });

  const toggleRow = (page: string) =>
    setSelected((prev) => {
      const next = new Set(prev);
      const all = CRUD_ACTIONS.every((a) => next.has(`${page}:${a}`));
      CRUD_ACTIONS.forEach((a) => (all ? next.delete(`${page}:${a}`) : next.add(`${page}:${a}`)));
      return next;
    });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Give the role a name.");
      return;
    }
    if (!selected.size) {
      toast.error("Choose at least one permission.");
      return;
    }
    const body = {
      name: name.trim(),
      description: description.trim() || undefined,
      permissions: [...selected],
      isActive,
    };
    try {
      if (role) await updateRole({ id: role._id, body }).unwrap();
      else await createRole(body).unwrap();
      toast.success(role ? "Role updated" : "Role created");
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to save the role"));
    }
  };

  return createPortal(
    <div className="fixed inset-0 bg-ink/50 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0" onClick={() => !saving && onClose()} />
      <form
        onSubmit={submit}
        className="relative bg-white rounded-2xl shadow-lg max-w-3xl w-full max-h-[92vh] flex flex-col overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-line-2 shrink-0">
          <h3 className="text-xl font-semibold text-ink flex items-center gap-2">
            <ShieldCheck className="text-primary" size={22} />
            {role ? "Edit Role" : "Create Custom Role"}
          </h3>
          <p className="text-sm text-ink-3 mt-0.5">
            Choose what people with this role may do on each page. Changes apply to everyone with
            the role on their next action.
          </p>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-ink-3 mb-1.5">Role name</label>
              <input
                type="text"
                aria-required="true"
                maxLength={60}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
                placeholder="e.g. Operations Manager"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-ink-3 mb-1.5">Status</label>
              <button
                type="button"
                onClick={() => setIsActive((v) => !v)}
                className={`w-full text-left rounded-xl px-4 py-2.5 text-sm border ${
                  isActive ? "border-accent/30 bg-accent/10 text-accent" : "border-line bg-bg text-ink-3"
                }`}
              >
                {isActive ? "Active" : "Disabled (users with this role lose access)"}
              </button>
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink-3 mb-1.5">Description</label>
            <input
              type="text"
              maxLength={300}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
              placeholder="What this role is for"
            />
          </div>

          <div className="border border-line-2 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead className="bg-bg/50 border-b border-line-2">
                  <tr>
                    <th className="px-4 py-2.5 type-th">Page</th>
                    {CRUD_ACTIONS.map((a) => (
                      <th key={a} className="px-2 py-2.5 type-th text-center">
                        {ACTION_LABEL[a]}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line-2">
                  {pages.map((p) => (
                    <tr key={p.key} className="hover:bg-bg/40">
                      <td className="px-4 py-2">
                        <button
                          type="button"
                          onClick={() => toggleRow(p.key)}
                          className="text-sm text-ink hover:text-primary text-left"
                          title="Select or clear the whole row"
                        >
                          {p.label}
                        </button>
                      </td>
                      {CRUD_ACTIONS.map((a) => {
                        const key = `${p.key}:${a}`;
                        const on = selected.has(key);
                        return (
                          <td key={a} className="px-2 py-2 text-center">
                            <button
                              type="button"
                              onClick={() => toggle(key)}
                              className={`${cell(on)} mx-auto`}
                              aria-label={`${ACTION_LABEL[a]} ${p.label}`}
                              aria-pressed={on}
                            >
                              {on && <Check size={12} strokeWidth={3} />}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="border border-line-2 rounded-xl p-4">
            <p className="text-sm font-semibold text-ink">Booking actions</p>
            <p className="text-xs text-ink-4 mb-3">
              Separate from Edit: a role can approve or assign without changing trip details.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {BOOKING_ACTIONS.map((a) => {
                const key = `/bookings:${a.key}`;
                const on = selected.has(key);
                return (
                  <button
                    type="button"
                    key={a.key}
                    onClick={() => toggle(key)}
                    className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-left ${
                      on ? "border-primary/30 bg-primary-tint/20" : "border-line-2 bg-white hover:bg-bg"
                    }`}
                  >
                    <span className={cell(on)}>{on && <Check size={12} strokeWidth={3} />}</span>
                    <span className="text-sm text-ink">{a.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-line-2 shrink-0 flex items-center gap-3">
          <span className="text-xs text-ink-4">
            {visiblePermissions(selected).length} permission(s)
          </span>
          <div className="flex gap-3 ml-auto">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" variant="primary" icon={saving ? Loader2 : undefined} disabled={saving}>
              {saving ? "Saving…" : role ? "Save Role" : "Create Role"}
            </Button>
          </div>
        </div>
      </form>
    </div>,
    document.body,
  );
};
