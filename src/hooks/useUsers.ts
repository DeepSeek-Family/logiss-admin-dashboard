import { formatUsDate } from "@/utils/helpers";
import { useState } from "react";
import {
  useGetDispatchersQuery,
  useCreateDispatcherMutation,
} from "@/redux/api/dispatcherManagementApi";
import { useToggleUserBannedMutation } from "@/redux/api/userApi";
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
  lastLogin?: string;
  permissions?: string[];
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
    role: (d.role || "dispatcher").toLowerCase(),
    status: d.isBanned ? "inactive" : "active",
    lastLogin: d.createdAt ? formatUsDate(d.createdAt) : "Active",
    permissions: d.accessScope || [],
  }));

  const toggleStatus = async (id: string) => {
    await toggleUserBanned(id).unwrap();
    refetch();
  };

  const inviteUser = async (userData: {
    firstName?: string;
    lastName?: string;
    email?: string;
    password?: string;
    contact?: string;
    permissions?: string[];
    role?: string;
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

      const payload = {
        firstName,
        middleName: roleText,
        lastName,
        email: userData.email || "",
        password: userData.password || "Password@123",
        contact,
        accessScope,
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
