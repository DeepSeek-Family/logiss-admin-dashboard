import { useState } from "react";
import { UserPlus, Loader2, Users, ShieldCheck, MailCheck } from "lucide-react";
import toast from "react-hot-toast";
import { Button, EmptyState, QueryFeedback, ConfirmationModal } from "@/shared/components/ui";
import { useUsers, type User } from "@/hooks/useUsers";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import {
  useRemoveDashboardAccessMutation,
  useResendDispatcherInviteMutation,
} from "@/redux/api/dispatcherManagementApi";
import { useMfaResetMutation } from "@/redux/api/mfaApi";

import {
  InviteUserModal,
  UsersTable,
  RolesPanel,
  InvitationsPanel,
  type InviteData,
} from "@/features/userAccess";

const emptyInviteData = (): InviteData => ({
  firstName: "",
  lastName: "",
  email: "",
  role: "",
  // Nothing ticked beforehand: access is chosen, never handed out by default.
  permissions: [],
});

const UserAccess = ({ role }: { role?: string | null }) => {
  const { users, loading, isError, loadError, toggleStatus, inviteUser, refetch } = useUsers();
  const [tab, setTab] = useState<"users" | "roles" | "invites">("users");
  const [mfaTarget, setMfaTarget] = useState<User | null>(null);
  const [resetMfa, { isLoading: resettingMfa }] = useMfaResetMutation();
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteData, setInviteData] = useState<InviteData>(emptyInviteData);
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [revokeTarget, setRevokeTarget] = useState<User | null>(null);
  const [revokeLoading, setRevokeLoading] = useState(false);
  const [resendInvite] = useResendDispatcherInviteMutation();
  const [removeDashboardAccess] = useRemoveDashboardAccessMutation();
  // QA-18: the email belongs to a rider/driver; server's explanation shown here.
  const [linkPrompt, setLinkPrompt] = useState<string | null>(null);

  const confirmResetMfa = async () => {
    if (!mfaTarget) return;
    try {
      await resetMfa(mfaTarget.id).unwrap();
      toast.success(`MFA reset for ${mfaTarget.email}. They set it up again at their next sign-in.`);
      setMfaTarget(null);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to reset MFA"));
    }
  };

  const handleResendInvite = async (user: User) => {
    try {
      const res = await resendInvite(user.id).unwrap();
      toast.success(`Invitation sent again to ${res?.data?.email || user.email}`);
    } catch (err) {
      toast.error(apiErrorMessage(err, "Failed to resend invitation"));
    }
  };

  const submitInvite = async (assignExisting = false) => {
    setInviteSubmitting(true);
    try {
      const result = await inviteUser({ ...inviteData, assignExisting });
      setShowInviteModal(false);
      setLinkPrompt(null);
      setInviteData(emptyInviteData());
      toast.success(result?.message || "User added — invitation sent");
    } catch (err) {
      const data = (err as { data?: { code?: string; message?: string } })?.data;
      if (!assignExisting && data?.code === "EMAIL_HAS_APP_ACCOUNT") {
        setLinkPrompt(data.message || "This email belongs to an existing app account.");
      } else {
        toast.error(apiErrorMessage(err, "Failed to add user"));
      }
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    void submitInvite();
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setRevokeLoading(true);
    try {
      // QA-18: a rider/driver keeps their app account; only dashboard access goes.
      if (revokeTarget.appAccount) await removeDashboardAccess(revokeTarget.id).unwrap();
      else await toggleStatus(revokeTarget.id);
      toast.success(revokeTarget.appAccount ? "Dashboard access removed" : "Access revoked");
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
            { key: "invites", label: "Invitations", icon: MailCheck },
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
      ) : tab === "invites" ? (
        <InvitationsPanel />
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
          onResetMfa={role === "admin" ? (user) => setMfaTarget(user) : undefined}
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
        isOpen={Boolean(mfaTarget)}
        title="Reset MFA?"
        message={
          mfaTarget
            ? `${mfaTarget.email} is signed out everywhere and signs in with their password only, or sets MFA up again if it is required. Use this when they lost their phone and recovery codes.`
            : ""
        }
        confirmText="Reset MFA"
        variant="urgent"
        isLoading={resettingMfa}
        onConfirm={confirmResetMfa}
        onClose={() => !resettingMfa && setMfaTarget(null)}
      />

      <ConfirmationModal
        isOpen={Boolean(linkPrompt)}
        title="Use the existing account?"
        message={`${linkPrompt ?? ""} They keep their app account, trips and history, and sign in to the dashboard with their current password.`}
        confirmText="Give dashboard access"
        variant="accent"
        isLoading={inviteSubmitting}
        onConfirm={() => void submitInvite(true)}
        onClose={() => !inviteSubmitting && setLinkPrompt(null)}
      />

      <ConfirmationModal
        isOpen={Boolean(revokeTarget)}
        title={revokeTarget?.appAccount ? "Remove dashboard access?" : "Revoke access?"}
        message={
          revokeTarget
            ? revokeTarget.appAccount
              ? `${[revokeTarget.firstName, revokeTarget.lastName].filter(Boolean).join(" ") || revokeTarget.name} will lose dashboard access. Their ${revokeTarget.appAccount} account in the app stays as it is.`
              : `${[revokeTarget.firstName, revokeTarget.lastName].filter(Boolean).join(" ") || revokeTarget.name} will lose dashboard access. You can restore them later if needed.`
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
