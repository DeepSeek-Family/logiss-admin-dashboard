import { formatUsDate } from "@/utils/helpers";
import { useState } from "react";
import {
  useGetDispatchersQuery,
  useCreateDispatcherMutation,
} from "@/redux/api/dispatcherManagementApi";
import { useToggleUserBannedMutation } from "@/redux/api/userApi";
import type { IDataScope } from "@/redux/api/dispatcherManagementApi";
import { CONTACT_FORMAT_HINT, normalizeContact } from "@/shared/utils/phone";

export interface User {
  id: string;
  name: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  contact?: string;
  role: string;
  status: "active" | "inactive";
  /** Date the account was created. */
  addedOn?: string;
  permissions?: string[];
  /** QA-17: role the access comes from (null = custom page list). */
  roleId?: string | null;
  roleName?: string;
  roleActive?: boolean;
  /** The role's permissions ("<page>" or "<page>:<action>"). */
  rolePermissions?: string[];
  /** QA-18: set when this is a rider/driver account that also has dashboard access. */
  appAccount?: "driver" | "rider";
  /** QA-17: Funding Sources whose data this user sees. */
  dataScope?: IDataScope;
  /** Phase 3: authenticator-app MFA is on. */
  mfaEnabled?: boolean;
}

export const useUsers = () => {
  const {
    data: apiResponse,
    isLoading: apiLoading,
    isError: isLoadError,
    error: loadError,
    refetch,
  } = useGetDispatchersQuery();
  const [createDispatcher] = useCreateDispatcherMutation();
  const [toggleUserBanned] = useToggleUserBannedMutation();
  const [error, setError] = useState<string | null>(null);

  const users: User[] = (apiResponse?.data || []).map((d) => ({
    id: d._id || d.id || "",
    name: [d.firstName, d.lastName].filter(Boolean).join(" ") || "Dispatcher User",
    firstName: d.firstName,
    middleName: d.middleName,
    lastName: d.lastName,
    email: d.email,
    contact: d.contact,
    // QA-18: a rider/driver with dashboard access is a dispatcher on this page.
    role: d.extraRoles?.includes("DISPATCHER")
      ? "dispatcher"
      : (d.role || "dispatcher").toLowerCase(),
    appAccount: d.extraRoles?.includes("DISPATCHER")
      ? d.role === "DRIVER"
        ? "driver"
        : "rider"
      : undefined,
    status: d.isBanned ? "inactive" : "active",
    addedOn: d.createdAt ? formatUsDate(d.createdAt) : "—",
    permissions: d.accessScope || [],
    roleId: d.roleId?._id ?? null,
    roleName: d.roleId?.name,
    roleActive: d.roleId ? d.roleId.isActive !== false : undefined,
    rolePermissions: d.roleId?.permissions,
    dataScope: d.dataScope,
    mfaEnabled: Boolean(d.mfa?.enabled),
  }));

  const toggleStatus = async (id: string) => {
    await toggleUserBanned(id).unwrap();
    refetch();
  };

  const inviteUser = async (userData: {
    firstName?: string;
    lastName?: string;
    email?: string;
    contact?: string;
    permissions?: string[];
    role?: string;
    roleId?: string;
    assignExisting?: boolean;
    dataScope?: IDataScope;
  }) => {
    try {
      const firstName = (userData.firstName || "").trim() || "User";
      const lastName = (userData.lastName || "").trim() || firstName;

      const rawPermissions: string[] = userData.permissions?.length
        ? userData.permissions
        : ["/dashboard", "/operations", "/bookings", "/drivers", "/riders"];

      const accessScope = rawPermissions.map((p: string) => (p.startsWith("/") ? p : `/${p}`));

      const contact = normalizeContact(userData.contact || "");
      if (!contact) throw new Error(CONTACT_FORMAT_HINT);

      const roleText = (userData.role || "").trim();

      // With a role the backend takes access from it (and the title from its name if empty).
      const payload = {
        firstName,
        ...(roleText ? { middleName: roleText } : {}),
        lastName,
        email: userData.email || "",
        contact,
        ...(userData.roleId ? { roleId: userData.roleId } : { accessScope }),
        ...(userData.assignExisting ? { assignExisting: true } : {}),
        ...(userData.dataScope ? { dataScope: userData.dataScope } : {}),
      };

      const result = await createDispatcher(payload).unwrap();
      refetch();
      return result;
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "Failed to invite user";
      setError(message);
      throw err;
    }
  };

  return {
    users,
    loading: apiLoading,
    isError: isLoadError,
    loadError,
    error,
    toggleStatus,
    inviteUser,
    refetch,
  };
};
