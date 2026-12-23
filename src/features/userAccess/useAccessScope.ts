import { useMemo } from "react";
import { useAppSelector } from "@/redux/hooks";
import { useGetCurrentUserProfileQuery } from "@/redux/api/userApi";
import { hasPermission, type PermissionAction } from "./permissions";
import type { IDataScope } from "@/redux/api/dispatcherManagementApi";

const readStoredUser = (): Record<string, unknown> | null => {
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem("logiss-user") : null;
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const toScope = (value: unknown): string[] | null =>
  Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : null;

/**
 * Signed-in user's dispatcher access scope (same sources as MainLayout:
 * /user/profile, then the stored login user).
 */
export const useAccessScope = (): string[] => {
  const reduxUser = useAppSelector((state) => (state as any).auth?.user) as
    | Record<string, unknown>
    | null
    | undefined;
  const { data } = useGetCurrentUserProfileQuery();
  return useMemo(() => {
    const stored = reduxUser || readStoredUser();
    return (
      toScope(data?.data?.accessScope) ||
      toScope(stored?.accessScope) ||
      toScope(stored?.permissions) ||
      []
    );
  }, [data?.data?.accessScope, reduxUser]);
};

/**
 * QA-17: check one action ("approve", "edit", ...) on one page for the signed-in
 * user. Super admins can do everything. The backend enforces the same rule;
 * this only stops the click early with a clear message.
 */
export const useCanAction = () => {
  const reduxUser = useAppSelector((state) => (state as any).auth?.user) as
    | Record<string, unknown>
    | null
    | undefined;
  const { data } = useGetCurrentUserProfileQuery();
  const profile = data?.data as Record<string, unknown> | undefined;
  const scope = useAccessScope();
  return useMemo(() => {
    const stored = reduxUser || readStoredUser();
    const role = String(profile?.role ?? stored?.role ?? "").toUpperCase();
    // Action list when the server sent one; otherwise the page list (page = all actions).
    const perms =
      toScope(profile?.permissions) ||
      (Array.isArray(stored?.accessScope) ? toScope(stored?.permissions) : null) ||
      scope;
    const set = new Set(perms);
    return (page: string, action: PermissionAction): boolean =>
      role === "SUPER_ADMIN" || role === "ADMIN" || hasPermission(set, page, action);
  }, [profile?.role, profile?.permissions, reduxUser, scope]);
};

/** The signed-in user's role ("SUPER_ADMIN", "DISPATCHER"), upper case; "" when unknown. */
export const useStaffRole = (): string => {
  const reduxUser = useAppSelector((state) => (state as any).auth?.user) as
    | Record<string, unknown>
    | null
    | undefined;
  const { data } = useGetCurrentUserProfileQuery();
  const profileRole = (data?.data as Record<string, unknown> | undefined)?.role;
  return useMemo(() => {
    const stored = reduxUser || readStoredUser();
    return String(profileRole ?? stored?.role ?? "").toUpperCase();
  }, [profileRole, reduxUser]);
};

/**
 * QA-17: the signed-in user's own data scope from /user/profile, as a picker
 * value. null = all data (Super Admin, or staff without a scope).
 */
export const useMyDataScope = (): IDataScope | null => {
  const { data } = useGetCurrentUserProfileQuery();
  const raw = (data?.data as { dataScope?: { countyIds?: string[]; includePrivatePay?: boolean } | null })
    ?.dataScope;
  return useMemo(
    () =>
      raw && Array.isArray(raw.countyIds)
        ? {
            all: false,
            payerIds: [],
            countyIds: raw.countyIds,
            includePrivatePay: Boolean(raw.includePrivatePay),
          }
        : null,
    [raw],
  );
};
