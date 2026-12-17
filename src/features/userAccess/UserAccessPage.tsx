import { useState } from "react";
import { UserPlus, Loader2, Users, ShieldCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Button, EmptyState, QueryFeedback, ConfirmationModal } from "@/shared/components/ui";
import { useUsers, type User } from "@/hooks/useUsers";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { useResendDispatcherInviteMutation } from "@/redux/api/dispatcherManagementApi";

import {
  InviteUserModal,
  UsersTable,
  RolesPanel,
  DEFAULT_DISPATCH_PERMISSIONS,
  type InviteData,
} from "@/features/userAccess";

const emptyInviteData = (): InviteData => ({
  firstName: "",
  lastName: "",
  email: "",
  role: "",
  permissions: [...DEFAULT_DISPATCH_PERMISSIONS],
});

const UserAccess = ({ role }: { role?: string | null }) => {
  const { users, loading, isError, loadError, toggleStatus, inviteUser, refetch } = useUsers();
  const [tab, setTab] = useState<"users" | "roles">("users");
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteData, setInviteData] = useState<InviteData>(emptyInviteData);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<User | null>(null);
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [resendInvite] = useResendDispatcherInviteMutation();

  const handleResendInvite = async (user: User) => {
    try {
      const res = await resendInvite(user.id).unwrap();
      toast.success(`Invitation sent again to ${res?.data?.email || user.email}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to resend invitation"));
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    setInviteSubmitting(true);
    try {
      const result = await inviteUser(inviteData);
      setShowInviteModal(false);
      setInviteData(emptyInviteData());
      toast.success(result?.message || "User added — invitation sent");
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to add user"));
    } finally {
      setInviteSubmitting(false);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeLoading(true);
    try {
      await toggleStatus(revokeTarget.id);
      toast.success("Access revoked");
      setRevokeTarget(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to revoke access"));
    } finally {
      setRevokeLoading(false);
    }
  };

  if (loading && users.length === 0 && !isError) {
    return (
      <div className="flex items-center justify-center h-[80vh]">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
          <p className="text-sm text-ink-4">Loading staff…</p>
        </div>
      </div>
    );
  }

  if (isError && users.length === 0) {
    return (
      <QueryFeedback
        title="Could not load users"
        message={apiErrorMessage(
          loadError,
          "Unable to fetch users. Check your connection and try again.",
        )}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <div className="space-y-8   duration-500 pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="type-page-title">User &amp; Role Management</h1>
          <p className="text-ink-3 font-semibold mt-1 tracking-normal">
            Add users and give them a role or choose the pages they can use
          </p>
        </div>
        {tab === "users" && (
          <Button variant="primary" icon={UserPlus} onClick={() => setShowInviteModal(true)}>
            Add User
          </Button>
        )}
      </div>

      <div className="flex gap-1 border-b border-line-2" role="tablist">
        {(
          [
            { key: "users", label: "Users", icon: Users },
            { key: "roles", label: "Roles", icon: ShieldCheck },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={tab === t.key}
            onClick={() => setTab(t.key)}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 -mb-px transition-colors ${
              tab === t.key
                ? "border-primary text-primary"
                : "border-transparent text-ink-3 hover:text-ink"
            }`}
          >
            <t.icon size={16} /> {t.label}
          </button>
        ))}
      </div>

      {tab === "roles" ? (
        <RolesPanel />
      ) : users.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No users yet"
          description="Add a user and give them a role or page permissions."
          action={
            <Button variant="primary" icon={UserPlus} onClick={() => setShowInviteModal(true)}>
              Add User
            </Button>
          }
        />
      ) : (
        <UsersTable
          users={users}
          onRevokeAccess={(user) => {
            if (user.status === "active") setRevokeTarget(user);
          }}
          onResendInvite={handleResendInvite}
          onRestoreAccess={async (user) => {
            try {
              await toggleStatus(user.id);
              toast.success("Access restored");
            } catch (err) {
              toast.error(apiErrorMessage(err, "Failed to restore access"));
            }
          }}
        />
      )}

      {showInviteModal && (
        <InviteUserModal
          inviteData={inviteData}
          setInviteData={setInviteData}
          onSubmit={handleInvite}
          onClose={() => !inviteSubmitting && setShowInviteModal(false)}
          isSubmitting={inviteSubmitting}
        />
      )}

      <ConfirmationModal
        isOpen={Boolean(revokeTarget)}
        title="Revoke access?"
        message={
          revokeTarget
            ? `${[revokeTarget.firstName, revokeTarget.lastName].filter(Boolean).join(" ") || revokeTarget.name} will lose dashboard access. You can restore them later if needed.`
            : ""
        }
        confirmText="Revoke access"
        variant="urgent"
        isLoading={revokeLoading}
        onConfirm={confirmRevoke}
        onClose={() => !revokeLoading && setRevokeTarget(null)}
      />
    </div>
  );
};

export default UserAccess;
