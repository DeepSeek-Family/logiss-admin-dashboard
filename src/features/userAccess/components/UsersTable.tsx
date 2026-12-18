import { useState } from "react";
import { Mail, Building2, Pencil, Send, ShieldCheck, Database } from "lucide-react";
import { Card, Badge, Avatar } from "@/shared/components/ui";
import { ALL_PERMISSIONS } from "../permissions";
import { AccessScopeModal } from "./AccessScopeModal";
import { describeDataScope, useDataScopeNames } from "./DataScopePicker";

interface UsersTableProps {
  users: any[];
  onRevokeAccess: (user: any) => void;
  onRestoreAccess: (user: any) => void;
  onResendInvite?: (user: any) => void;
  /** Phase 3, Super Admin only: clear the user's MFA (lost phone). */
  onResetMfa?: (user: any) => void;
}

const scopeTriggerClass =
  "text-left rounded-lg transition-colors hover:ring-2 hover:ring-primary/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30";

export const UsersTable = ({
  users,
  onRevokeAccess,
  onRestoreAccess,
  onResendInvite,
  onResetMfa,
}: UsersTableProps) => {
  // Keep the id, not a copy: the modal then reads the current row after a save or refetch.
  const [scopeUserId, setScopeUserId] = useState<string | null>(null);
  const [scopeEdit, setScopeEdit] = useState(false);
  const scopeNames = useDataScopeNames();
  const scopeUser = scopeUserId ? users.find((u) => u.id === scopeUserId) ?? null : null;
  const openScope = (user: any, edit = false) => {
    setScopeEdit(edit);
    setScopeUserId(user.id);
  };

  return (
    <>
      <Card className="overflow-hidden border-line-2 shadow-sm">
        <div className="overflow-x-auto scrollbar-hide">
          <table className="w-full text-left">
            <thead className="bg-bg/50 border-b border-line-2">
              <tr>
                <th className="px-5 py-2.5 type-th whitespace-nowrap">User</th>
                <th className="px-5 py-2.5 type-th whitespace-nowrap">Title</th>
                <th className="px-5 py-2.5 type-th whitespace-nowrap">Access Scope</th>
                <th className="px-5 py-2.5 type-th whitespace-nowrap">Status</th>
                <th className="px-5 py-2.5 type-th whitespace-nowrap">Added</th>
                <th className="px-5 py-2.5 type-th whitespace-nowrap text-right">Access</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line-2">
              {users.map((user: any) => {
                const displayFirst = user.firstName || "";
                const displayLast = user.lastName || "";
                const initials =
                  `${displayFirst[0] || ""}${displayLast[0] || ""}`.toUpperCase() ||
                  user.name?.slice(0, 2).toUpperCase() ||
                  "U";
                return (
                  <tr
                    key={user.id}
                    className={`hover:bg-bg/50 transition-colors group ${user.status === "inactive" ? "bg-bg/40" : ""}`}
                  >
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-4">
                        <Avatar initials={initials} size="sm" />
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-ink flex flex-wrap items-center gap-x-2 gap-y-1">
                            {[displayFirst, displayLast].filter(Boolean).join(" ") || user.name}
                            {user.appAccount ? (
                              <Badge variant="neutral" className="text-xs">
                                Also {user.appAccount}
                              </Badge>
                            ) : null}
                          </p>
                          <p className="text-xs text-ink-4 flex items-center gap-1 mt-0.5 break-all">
                            <Mail size={10} className="shrink-0" /> {user.email}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4">
                      <span
                        className="text-sm font-medium text-ink"
                        title={user.middleName || undefined}
                      >
                        {user.middleName?.trim() || "—"}
                      </span>
                    </td>
                    <td className="px-6 py-4">
                      {user.role === "admin" ? (
                        <button
                          type="button"
                          className={scopeTriggerClass}
                          onClick={() => openScope(user)}
                        >
                          <span className="text-xs font-medium text-primary underline-offset-2 hover:underline">
                            Full access · {ALL_PERMISSIONS.length} pages
                          </span>
                        </button>
                      ) : user.role === "facility" ? (
                        <button
                          type="button"
                          className={scopeTriggerClass}
                          onClick={() => openScope(user)}
                        >
                          <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-3 hover:text-primary">
                            <Building2 size={11} className="text-ink-4" />
                            {user.facility || "Facility"} · view pages
                          </span>
                        </button>
                      ) : user.roleName ? (
                        <button
                          type="button"
                          className={scopeTriggerClass}
                          onClick={() => openScope(user)}
                        >
                          <Badge
                            variant={user.roleActive === false ? "neutral" : "primary"}
                            className="text-xs cursor-pointer inline-flex items-center gap-1"
                          >
                            <ShieldCheck size={11} /> {user.roleName}
                            {user.roleActive === false ? " (disabled)" : ""}
                          </Badge>
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={scopeTriggerClass}
                          onClick={() => openScope(user)}
                        >
                          <Badge variant="primary" className="text-xs cursor-pointer">
                            {user.permissions?.length ?? 0} / {ALL_PERMISSIONS.length} permissions
                          </Badge>
                        </button>
                      )}
                      {user.role === "dispatcher" ? (
                        <p
                          className="mt-1 text-xs text-ink-4 flex items-center gap-1"
                          title="Funding Sources whose data this user sees"
                        >
                          <Database size={11} className="shrink-0" />
                          {describeDataScope(user.dataScope, scopeNames)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-6 py-4">
                      <Badge
                        variant={user.status === "active" ? "accent" : "neutral"}
                        className="uppercase font-semibold"
                      >
                        {user.status}
                      </Badge>
                      {user.mfaEnabled && (
                        <p className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent">
                          <ShieldCheck size={11} /> MFA on
                        </p>
                      )}
                    </td>
                    <td className="px-6 py-4">
                      <span className="text-xs text-ink-4">{user.addedOn}</span>
                    </td>
                    <td className="px-6 py-4 text-right min-w-[13rem]">
                      {/* Buttons wrap inside the cell instead of running past the table edge. */}
                      <div className="flex flex-wrap items-center justify-end gap-2 [&>button]:whitespace-nowrap">
                      {user.role === "dispatcher" && (
                        <button
                          type="button"
                          onClick={() => openScope(user, true)}
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs bg-primary/10 text-primary border-primary/30 hover:bg-primary hover:text-white"
                        >
                          <Pencil size={12} /> Edit Access
                        </button>
                      )}
                      {user.role === "dispatcher" && user.status === "active" && !user.appAccount && onResendInvite && (
                        <button
                          type="button"
                          onClick={() => onResendInvite(user)}
                          title="Email a new single-use link to set the password"
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs bg-bg text-ink-3 border-line hover:bg-ink hover:text-white"
                        >
                          <Send size={12} /> Resend Invite
                        </button>
                      )}
                      {user.mfaEnabled && onResetMfa && (
                        <button
                          type="button"
                          onClick={() => onResetMfa(user)}
                          title="Lost phone: clear MFA so they set it up again"
                          className="inline-flex items-center gap-1 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs bg-bg text-ink-3 border-line hover:bg-ink hover:text-white"
                        >
                          <ShieldCheck size={12} /> Reset MFA
                        </button>
                      )}
                      {user.id !== "LOGISS-882" && (
                        <button
                          type="button"
                          onClick={() =>
                            user.status === "active" ? onRevokeAccess(user) : onRestoreAccess(user)
                          }
                          className={`text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors border shadow-2xs ${
                            user.status === "active"
                              ? "bg-urgent/10 text-urgent border-urgent/30 hover:bg-urgent hover:text-white"
                              : "bg-accent/10 text-accent border-accent/30 hover:bg-accent hover:text-white"
                          }`}
                        >
                          {user.status !== "active"
                            ? "Restore Access"
                            : user.appAccount
                              ? "Remove Dashboard Access"
                              : "Revoke Access"}
                        </button>
                      )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Card>

      {scopeUser ? <AccessScopeModal
          user={scopeUser}
          startInEdit={scopeEdit}
          onClose={() => setScopeUserId(null)}
        /> : null}
    </>
  );
};
