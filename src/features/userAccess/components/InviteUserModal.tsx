import React, { useState } from "react";
import { createPortal } from "react-dom";
import { Users, Check, Mail } from "lucide-react";
import { Button, Badge, PhoneInput } from "@/shared/components/ui";
import { PERMISSION_GROUPS, ALL_PERMISSIONS } from "../permissions";
import { useGetRolesQuery } from "@/redux/api/rolesApi";
import { CONTACT_FORMAT_HINT, normalizeContact } from "@/shared/utils/phone";
import type { IDataScope } from "@/redux/api/dispatcherManagementApi";
import { DataScopePicker, isEmptyDataScope } from "./DataScopePicker";
import { useMyDataScope } from "../useAccessScope";

export interface InviteData {
  firstName: string;
  lastName: string;
  email: string;
  role: string;
  permissions: string[];
  /** QA-17: give access through a role instead of a page list. */
  roleId?: string;
  facility?: string;
  contact?: string;
  /** Must be chosen, except by staff with a scope of their own (then: that scope). */
  dataScope?: IDataScope;
}

interface InviteUserModalProps {
  inviteData: InviteData;
  setInviteData: (val: InviteData) => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
  isSubmitting?: boolean;
}

export const InviteUserModal = ({
  inviteData,
  setInviteData,
  onSubmit,
  onClose,
  isSubmitting = false,
}: InviteUserModalProps) => {
  const [contactError, setContactError] = useState("");
  const { data: roles = [] } = useGetRolesQuery();
  const activeRoles = roles.filter((r) => r.isActive);
  const chosenRole = activeRoles.find((r) => r._id === inviteData.roleId);
  const myScope = useMyDataScope();
  // QA 25 Dec 2026: "All data" used to be chosen beforehand, so a new user could
  // get every Funding Source's records by a quick click.
  const dataScope = inviteData.dataScope ?? myScope;
  const [scopeError, setScopeError] = useState("");
  const [accessError, setAccessError] = useState("");
  const perms = inviteData.permissions || [];

  const handleSubmit = (e: React.FormEvent) => {
    if (!normalizeContact(inviteData.contact || "")) {
      e.preventDefault();
      setContactError(CONTACT_FORMAT_HINT);
      return;
    }
    setContactError("");
    if (!dataScope) {
      e.preventDefault();
      setScopeError("Choose whose data this user sees: all data, or only selected.");
      return;
    }
    if (isEmptyDataScope(dataScope)) {
      e.preventDefault();
      setScopeError("Tick at least one organization, Funding Source or Private pay.");
      return;
    }
    setScopeError("");
    if (!chosenRole && perms.length === 0) {
      e.preventDefault();
      setAccessError("Choose a role, or tick at least one page.");
      return;
    }
    setAccessError("");
    onSubmit(e);
  };

  const togglePerm = (key: string) => {
    setInviteData({
      ...inviteData,
      permissions: perms.includes(key) ? perms.filter((k) => k !== key) : [...perms, key],
    });
  };

  const toggleGroup = (groupKeys: string[]) => {
    const allOn = groupKeys.every((k) => perms.includes(k));
    setInviteData({
      ...inviteData,
      permissions: allOn
        ? perms.filter((k) => !groupKeys.includes(k))
        : [...new Set([...perms, ...groupKeys])],
    });
  };

  const setAll = (on: boolean) =>
    setInviteData({ ...inviteData, permissions: on ? [...ALL_PERMISSIONS] : [] });

  return createPortal(
    <div className="fixed inset-0 bg-ink/50 z-[100] flex items-center justify-center p-4 sm:p-6">
      <div className="absolute inset-0" onClick={() => !isSubmitting && onClose()} />
      <div className="relative bg-white rounded-2xl shadow-lg max-w-2xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 border-b border-line-2 shrink-0 flex items-center justify-between">
          <div>
            <h3 className="text-xl font-semibold text-ink flex items-center gap-2">
              <Users className="text-primary" size={22} /> Add New User
            </h3>
            <p className="text-sm text-ink-3 mt-0.5">
              Fill in the user's details and choose a role or the pages they can use. They get an email invitation to set their own password.
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            {/* Name */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">First Name</label>
                <input
                  type="text"
                  required
                  value={inviteData.firstName}
                  onChange={(e) => setInviteData({ ...inviteData, firstName: e.target.value })}
                  className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
                  placeholder="Jane"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">Last Name</label>
                <input
                  type="text"
                  required
                  value={inviteData.lastName}
                  onChange={(e) => setInviteData({ ...inviteData, lastName: e.target.value })}
                  className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
                  placeholder="Doe"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={inviteData.email}
                  onChange={(e) => setInviteData({ ...inviteData, email: e.target.value })}
                  className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
                  placeholder="jane@logiss.com"
                />
                <p className="mt-1.5 text-xs text-ink-4">
                  If this email already has a rider or driver account, you will be asked to add
                  dashboard access to that same account.
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">Job Title</label>
                <input
                  type="text"
                  required={!chosenRole}
                  value={inviteData.role}
                  onChange={(e) => setInviteData({ ...inviteData, role: e.target.value })}
                  className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
                  placeholder={chosenRole ? `Defaults to ${chosenRole.name}` : "e.g. Dispatcher, Supervisor"}
                />
              </div>
            </div>

            {/* Contact + invitation note */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">
                  Contact Number
                </label>
                <PhoneInput
                  required
                  value={inviteData.contact || ""}
                  onChange={(contact) => {
                    setInviteData({ ...inviteData, contact });
                    if (contactError) setContactError("");
                  }}
                  invalid={Boolean(contactError)}
                  className="w-full bg-bg border border-line rounded-xl focus-within:ring-4 focus-within:ring-primary/10"
                  placeholder="202 555 0123"
                />
                {contactError && (
                  <p className="mt-1.5 text-xs font-semibold text-urgent">{contactError}</p>
                )}
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink-3 mb-1.5">Password</label>
                <div className="flex items-start gap-2 bg-bg border border-line rounded-xl px-4 py-2.5 text-xs text-ink-3">
                  <Mail size={16} className="text-primary shrink-0" />
                  <span>
                    No password here. A secure link (single use, 48 hours) is emailed so they set
                    their own.
                  </span>
                </div>
              </div>
            </div>

            {/* QA-17: role or custom pages */}
            <div>
              <label className="block text-xs font-semibold text-ink-3 mb-1.5">Access</label>
              <select
                value={inviteData.roleId || ""}
                onChange={(e) => setInviteData({ ...inviteData, roleId: e.target.value || undefined })}
                className="w-full bg-bg border border-line rounded-xl px-4 py-2.5 text-sm focus:ring-4 focus:ring-primary/10 outline-none"
              >
                <option value="">Custom pages (tick them below)</option>
                {activeRoles.map((r) => (
                  <option key={r._id} value={r._id}>
                    Role: {r.name}
                  </option>
                ))}
              </select>
              {chosenRole?.description ? (
                <p className="mt-1.5 text-xs text-ink-4">{chosenRole.description}</p>
              ) : null}
              {accessError ? (
                <p className="mt-2 text-xs font-medium text-urgent">{accessError}</p>
              ) : null}
            </div>

            {/* QA-17: whose data (Funding Sources) */}
            <div className="border border-line-2 rounded-xl p-4">
              <DataScopePicker
                value={dataScope}
                onChange={(next) => {
                  setInviteData({ ...inviteData, dataScope: next });
                  setScopeError("");
                }}
                disabled={isSubmitting}
              />
              {scopeError ? <p className="mt-2 text-xs font-medium text-urgent">{scopeError}</p> : null}
            </div>

            {/* Dispatch permission matrix */}
            {!chosenRole && (
            <div className="border border-line-2 rounded-xl overflow-hidden">
              <div className="flex items-center justify-between px-4 py-3 border-b border-line-2 bg-bg/40">
                <div>
                  <p className="text-sm font-semibold text-ink">Page Permissions</p>
                  <p className="text-xs text-ink-4">
                    {perms.length} of {ALL_PERMISSIONS.length} pages enabled
                  </p>
                </div>
                <div className="flex items-center gap-3">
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
              <div className="max-h-[40vh] overflow-y-auto divide-y divide-line-2">
                {PERMISSION_GROUPS.map((g) => {
                  const groupKeys = g.perms.map((p) => p.key);
                  const allOn = groupKeys.every((k) => perms.includes(k));
                  const someOn = groupKeys.some((k) => perms.includes(k));
                  return (
                    <div key={g.group} className="p-3">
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
                          const on = perms.includes(p.key);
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
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            )}
          </div>

          <div className="flex items-center gap-3 px-6 py-4 border-t border-line-2 shrink-0">
            <Badge variant="primary" className="text-xs">
              {chosenRole ? `Role: ${chosenRole.name}` : `${perms.length} page permissions selected`}
            </Badge>
            <div className="flex gap-3 ml-auto">
              <Button type="button" variant="outline" onClick={onClose} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button type="submit" variant="primary" disabled={isSubmitting}>
                {isSubmitting ? "Adding…" : "Add User"}
              </Button>
            </div>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};
