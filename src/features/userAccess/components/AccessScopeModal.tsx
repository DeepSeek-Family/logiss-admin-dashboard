import { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, Check, LayoutGrid, Pencil, Loader2, ShieldCheck, Database } from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button } from "@/shared/components/ui";
import {
  ALL_DATA_SCOPE,
  useUpdateDispatcherAccessMutation,
  type IDataScope,
} from "@/redux/api/dispatcherManagementApi";
import {
  DataScopePicker,
  describeDataScope,
  isEmptyDataScope,
  useDataScopeNames,
} from "./DataScopePicker";
import { useGetRolesQuery } from "@/redux/api/rolesApi";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { ALL_PERMISSIONS, PERMISSION_GROUPS, visiblePermissions } from "../permissions";
import { permissionsForUser, roleHasActionLimits, rolePages } from "../utils/permissionLabels";

interface AccessScopeModalProps {
  user: {
    id?: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    role?: string;
    permissions?: string[];
    /** QA-17: the user's role, when access comes from a role. */
    roleId?: string | null;
    roleName?: string;
    roleActive?: boolean;
    rolePermissions?: string[];
    /** QA-17: Funding Sources whose data the user sees. */
    dataScope?: IDataScope;
  };
  onClose: () => void;
  /** Open straight into edit mode (from the table's "Edit Access" button). */
  startInEdit?: boolean;
}

const normalizeKey = (key: string) => (key.startsWith("/") ? key : `/${key}`);

export const AccessScopeModal = ({ user, onClose, startInEdit = false }: AccessScopeModalProps) => {
  const displayName =
    [user.firstName, user.lastName].filter(Boolean).join(" ") || user.name || "User";
  const role = (user.role || "dispatcher").toLowerCase();
  // Only dispatchers have an editable access scope; admins always have full access.
  const canEdit = role === "dispatcher" && Boolean(user.id);

  const [editing, setEditing] = useState(startInEdit && canEdit);
  const [selected, setSelected] = useState<string[]>(() =>
    (user.permissions || []).map(normalizeKey),
  );
  const [updateAccess, { isLoading: saving }] = useUpdateDispatcherAccessMutation();
  // "" = custom page list; otherwise the chosen role's id.
  const [roleChoice, setRoleChoice] = useState<string>(user.roleId || "");
  const { data: roles = [] } = useGetRolesQuery(undefined, { skip: !canEdit });
  const chosenRole = roles.find((r) => r._id === roleChoice);
  const [dataScope, setDataScope] = useState<IDataScope>(user.dataScope ?? ALL_DATA_SCOPE);
  const scopeNames = useDataScopeNames();
  // Set when the custom list was copied from a role whose pages had action limits.
  const [copiedFrom, setCopiedFrom] = useState<{ name: string; limited: boolean } | null>(null);

  // QA-17: leaving a role for "Custom pages" starts from that role's pages, not an empty list.
  // A user who was on a custom list (no role) gets their own list back instead.
  const changeRoleChoice = (next: string) => {
    if (next === roleChoice) return;
    if (!next && roleChoice) {
      const leaving = roles.find((r) => r._id === roleChoice);
      const perms =
        leaving?.permissions ?? (roleChoice === user.roleId ? user.rolePermissions : undefined);
      if (user.roleId && perms) {
        setSelected(rolePages(perms));
        setCopiedFrom({
          name: leaving?.name ?? user.roleName ?? "the role",
          limited: roleHasActionLimits(perms),
        });
      } else {
        setSelected((user.permissions || []).map(normalizeKey));
        setCopiedFrom(null);
      }
    } else if (next) {
      setCopiedFrom(null);
    }
    setRoleChoice(next);
  };

  // Paths the user already has that are not in the matrix — kept as-is on save.
  const extraKeys = useMemo(
    () => selected.filter((k) => !ALL_PERMISSIONS.includes(k)),
    [selected],
  );

  const items = permissionsForUser(user);
  const byGroup = items.reduce<Record<string, typeof items>>((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {});

  const togglePerm = (key: string) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));

  const toggleGroup = (groupKeys: string[]) =>
    setSelected((prev) => {
      const allOn = groupKeys.every((k) => prev.includes(k));
      return allOn
        ? prev.filter((k) => !groupKeys.includes(k))
        : [...new Set([...prev, ...groupKeys])];
    });

  const setAll = (on: boolean) =>
    setSelected(on ? [...new Set([...ALL_PERMISSIONS, ...extraKeys])] : []);

  const cancelEdit = () => {
    setSelected((user.permissions || []).map(normalizeKey));
    setRoleChoice(user.roleId || "");
    setCopiedFrom(null);
    setDataScope(user.dataScope ?? ALL_DATA_SCOPE);
    setEditing(false);
  };

  const save = async () => {
    if (!user.id) return;
    if (isEmptyDataScope(dataScope)) {
      toast.error("Tick at least one organization, Funding Source or Private pay.");
      return;
    }
    try {
      if (roleChoice) {
        const role = chosenRole
          ? {
              _id: chosenRole._id,
              name: chosenRole.name,
              isActive: chosenRole.isActive,
              permissions: chosenRole.permissions,
            }
          : undefined;
        await updateAccess({ id: user.id, roleId: roleChoice, role, dataScope }).unwrap();
      } else
        await updateAccess({ id: user.id, roleId: null, accessScope: selected, dataScope }).unwrap();
      toast.success("Access updated");
      onClose();
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to update page access"));
    }
  };

  const close = () => !saving && onClose();

  return createPortal(
    <div className="fixed inset-0 bg-ink/50 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0" onClick={close} aria-hidden />
      <div
        className="relative bg-white rounded-2xl shadow-lg max-w-lg w-full max-h-[85vh] flex flex-col overflow-hidden border border-line-2"
        role="dialog"
        aria-labelledby="access-scope-title"
      >
        <div className="px-6 py-5 border-b border-line-2 shrink-0 flex items-start justify-between gap-4">
          <div>
            <h3
              id="access-scope-title"
              className="text-lg font-semibold text-ink flex items-center gap-2"
            >
              <LayoutGrid className="text-primary" size={20} />
              {editing ? "Edit page access" : "Page access"}
            </h3>
            <p className="text-sm text-ink-3 mt-0.5">{displayName}</p>
            {user.email ? <p className="text-xs text-ink-4 mt-0.5">{user.email}</p> : null}
            {!editing && user.roleName ? (
              <p className="text-xs text-primary font-semibold mt-1 flex items-center gap-1">
                <ShieldCheck size={12} /> Role: {user.roleName}
                {user.roleActive === false ? " (disabled, no access right now)" : ""}
              </p>
            ) : null}
            {!editing && role === "dispatcher" ? (
              <p className="text-xs text-ink-3 mt-1 flex items-center gap-1">
                <Database size={12} className="text-primary" /> Data:{" "}
                {describeDataScope(user.dataScope, scopeNames)}
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={close}
            className="p-2 rounded-xl text-ink-4 hover:bg-bg transition-colors"
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        {editing ? (
          <div className="flex-1 overflow-y-auto">
            <div className="px-6 py-3 border-b border-line-2">
              <label className="block text-xs font-semibold text-ink-3 mb-1.5">Access from</label>
              <select
                value={roleChoice}
                onChange={(e) => changeRoleChoice(e.target.value)}
                className="w-full bg-bg border border-line rounded-xl px-3 py-2 text-sm outline-none focus:ring-4 focus:ring-primary/10"
              >
                <option value="">Custom pages (choose below)</option>
                {roles
                  .filter((r) => r.isActive || r._id === roleChoice)
                  .map((r) => (
                    <option key={r._id} value={r._id}>
                      Role: {r.name}
                      {r.isActive ? "" : " (disabled)"}
                    </option>
                  ))}
              </select>
            </div>
            <div className="px-6 py-4 border-b border-line-2">
              <DataScopePicker value={dataScope} onChange={setDataScope} disabled={saving} />
            </div>
            {chosenRole ? (
              <div className="px-6 py-4 space-y-2">
                {chosenRole.description ? (
                  <p className="text-sm text-ink-3">{chosenRole.description}</p>
                ) : null}
                <p className="text-xs text-ink-4">
                  {visiblePermissions(chosenRole.permissions).length} permission(s). Edit the role under the Roles tab
                  to change what everyone with it can do.
                </p>
              </div>
            ) : (
            <>
            {copiedFrom ? (
              <div className="px-6 py-3 border-b border-line-2 bg-primary/5 text-xs text-ink-3">
                Pages copied from role <span className="font-semibold text-ink">{copiedFrom.name}</span>.
                {copiedFrom.limited
                  ? " Custom pages allow every action on a ticked page; the role's action limits (for example view only) do not carry over."
                  : ""}
              </div>
            ) : null}
            <div className="flex items-center justify-between px-6 py-3 border-b border-line-2 bg-bg/40">
              <span className="text-xs text-ink-4">Tap a page to select or unselect it.</span>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => setAll(true)}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Select all
                </button>
                <button
                  type="button"
                  onClick={() => setAll(false)}
                  className="text-xs font-semibold text-ink-4 hover:underline"
                >
                  Clear
                </button>
              </div>
            </div>
            <div className="divide-y divide-line-2">
              {PERMISSION_GROUPS.map((g) => {
                const groupKeys = g.perms.map((p) => p.key);
                const allOn = groupKeys.every((k) => selected.includes(k));
                const someOn = groupKeys.some((k) => selected.includes(k));
                return (
                  <div key={g.group} className="px-6 py-3">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-xs font-bold text-ink-3 uppercase tracking-wide">
                        {g.group}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleGroup(groupKeys)}
                        className={`text-xs font-semibold px-2 py-0.5 rounded-full border transition-colors ${allOn ? "bg-primary text-white border-primary" : someOn ? "bg-primary/10 text-primary border-primary/20" : "bg-white text-ink-4 border-line-2 hover:bg-bg"}`}
                      >
                        {allOn ? "All on" : "Select group"}
                      </button>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                      {g.perms.map((p) => {
                        const on = selected.includes(p.key);
                        return (
                          <button
                            type="button"
                            key={p.key}
                            onClick={() => togglePerm(p.key)}
                            className={`flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left transition-colors ${on ? "border-primary/30 bg-primary-tint/20" : "border-line-2 bg-white hover:bg-bg"}`}
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${on ? "bg-primary border-primary text-white" : "border-line-2 bg-white"}`}
                            >
                              {on && <Check size={11} strokeWidth={3} />}
                            </span>
                            <span
                              className={`text-xs font-medium ${on ? "text-ink font-semibold" : "text-ink-3"}`}
                            >
                              {p.label}
                            </span>
                            <span className="ml-auto text-xs text-ink-4 font-mono">{p.key}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
              {extraKeys.length > 0 && (
                <div className="px-6 py-3">
                  <span className="block mb-2 text-xs font-bold tracking-wide uppercase text-ink-3">
                    Other
                  </span>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {extraKeys.map((key) => (
                      <button
                        type="button"
                        key={key}
                        onClick={() => togglePerm(key)}
                        className="flex items-center gap-2 px-2.5 py-2 rounded-lg border text-left border-primary/30 bg-primary-tint/20"
                      >
                        <span className="flex items-center justify-center w-4 h-4 text-white border rounded bg-primary border-primary shrink-0">
                          <Check size={11} strokeWidth={3} />
                        </span>
                        <span className="text-xs font-semibold text-ink font-mono">{key}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
            </>
            )}
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {items.length === 0 ? (
              <p className="text-sm text-ink-4 text-center py-8">No page permissions assigned.</p>
            ) : (
              Object.entries(byGroup).map(([group, groupItems]) => (
                <div key={group}>
                  <p className="text-xs font-bold text-ink-3 uppercase tracking-wide mb-2">{group}</p>
                  <ul className="space-y-1.5">
                    {groupItems.map((item) => (
                      <li
                        key={item.key}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl bg-bg/60 border border-line-2 text-sm"
                      >
                        <span className="w-5 h-5 rounded-md bg-accent/15 text-accent flex items-center justify-center shrink-0">
                          <Check size={12} strokeWidth={3} />
                        </span>
                        <span className="font-medium text-ink">{item.label}</span>
                        {item.actions ? (
                          <span className="text-xs text-ink-4 ml-auto text-right">{item.actions}</span>
                        ) : (
                          <span className="text-xs text-ink-4 ml-auto font-mono">{item.key}</span>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>
        )}

        <div className="px-6 py-4 border-t border-line-2 shrink-0 flex items-center gap-3">
          {editing ? (
            <>
              <Badge variant="primary" className="text-xs">
                {chosenRole ? `Role: ${chosenRole.name}` : `${selected.length} page(s) selected`}
              </Badge>
              <div className="flex gap-3 ml-auto">
                <Button type="button" variant="outline" onClick={cancelEdit} disabled={saving}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  variant="primary"
                  icon={saving ? Loader2 : undefined}
                  onClick={save}
                  disabled={saving}
                >
                  {saving ? "Saving…" : "Save"}
                </Button>
              </div>
            </>
          ) : (
            <div className="flex gap-3 ml-auto">
              <Button type="button" variant="outline" onClick={close}>
                Close
              </Button>
              {canEdit && (
                <Button type="button" variant="primary" icon={Pencil} onClick={() => setEditing(true)}>
                  Edit access
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
};
