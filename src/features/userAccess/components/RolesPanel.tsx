import { useState } from "react";
import { Pencil, Plus, ShieldCheck, Trash2 } from "lucide-react";
import toast from "react-hot-toast";
import { Badge, Button, Card, ConfirmationModal, EmptyState, QueryFeedback } from "@/shared/components/ui";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { useDeleteRoleMutation, useGetRolesQuery, type IRole } from "@/redux/api/rolesApi";
import { visiblePermissions } from "../permissions";
import { RoleEditorModal } from "./RoleEditorModal";

/** QA-17: list of staff roles with create / edit / delete. */
export const RolesPanel = () => {
  const { data: roles = [], isLoading, isError, error, refetch } = useGetRolesQuery();
  const [deleteRole, { isLoading: deleting }] = useDeleteRoleMutation();
  const [editing, setEditing] = useState<IRole | null | undefined>(undefined);
  const [deleteTarget, setDeleteTarget] = useState<IRole | null>(null);

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await deleteRole(deleteTarget._id).unwrap();
      toast.success("Role deleted");
      setDeleteTarget(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to delete the role"));
    }
  };

  if (isError && roles.length === 0) {
    return (
      <QueryFeedback
        title="Could not load roles"
        message={apiErrorMessage(error, "Unable to fetch roles. Try again.")}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <p className="text-sm text-ink-3">
          A role is a set of permissions, one per action on a page. Change a role and everyone who
          has it changes too. "Users" counts only people whose access comes from the role, not
          people with their own page list (Custom pages).
        </p>
        <Button variant="primary" icon={Plus} onClick={() => setEditing(null)}>
          Create Role
        </Button>
      </div>

      {!isLoading && roles.length === 0 ? (
        <EmptyState
          icon={ShieldCheck}
          title="No roles yet"
          description="Create a role to give several users the same access."
        />
      ) : (
        <Card className="overflow-hidden border-line-2 shadow-sm">
          <div className="overflow-x-auto scrollbar-hide">
            <table className="w-full text-left">
              <thead className="bg-bg/50 border-b border-line-2">
                <tr>
                  <th className="px-5 py-2.5 type-th whitespace-nowrap">Role</th>
                  <th className="px-5 py-2.5 type-th whitespace-nowrap">Permissions</th>
                  <th className="px-5 py-2.5 type-th whitespace-nowrap">Users</th>
                  <th className="px-5 py-2.5 type-th whitespace-nowrap">Status</th>
                  <th className="px-5 py-2.5 type-th whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line-2">
                {roles.map((r) => (
                  <tr key={r._id} className="hover:bg-bg/50 transition-colors">
                    <td className="px-5 py-3">
                      <p className="text-sm font-medium text-ink">{r.name}</p>
                      {r.description ? (
                        <p className="text-xs text-ink-4 mt-0.5 max-w-md">{r.description}</p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant="primary" className="text-xs">
                        {visiblePermissions(r.permissions).length}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-sm text-ink">{r.userCount ?? 0}</td>
                    <td className="px-5 py-3">
                      <Badge
                        variant={r.isActive ? "accent" : "neutral"}
                        className="uppercase font-semibold"
                      >
                        {r.isActive ? "active" : "disabled"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setEditing(r)}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs bg-primary/10 text-primary border-primary/30 hover:bg-primary hover:text-white"
                        >
                          <Pencil size={12} /> Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          disabled={(r.userCount ?? 0) > 0}
                          title={
                            (r.userCount ?? 0) > 0
                              ? "Move its users to another role first"
                              : "Delete this role"
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs bg-urgent/10 text-urgent border-urgent/30 hover:bg-urgent hover:text-white disabled:opacity-40 disabled:pointer-events-none"
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {editing !== undefined && (
        <RoleEditorModal role={editing} onClose={() => setEditing(undefined)} />
      )}

      <ConfirmationModal
        isOpen={Boolean(deleteTarget)}
        title="Delete role?"
        message={deleteTarget ? `"${deleteTarget.name}" will be removed. This can't be undone.` : ""}
        confirmText="Delete role"
        variant="urgent"
        isLoading={deleting}
        onConfirm={confirmDelete}
        onClose={() => !deleting && setDeleteTarget(null)}
      />
    </div>
  );
};
