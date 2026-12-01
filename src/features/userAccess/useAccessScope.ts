import { useMemo } from "react";
import { useAppSelector } from "@/redux/hooks";
import { useGetCurrentUserProfileQuery } from "@/redux/api/userApi";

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
