import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
  type FetchBaseQueryMeta,
} from "@reduxjs/toolkit/query/react";
import {
  RESET_PASSWORD_TOKEN_KEY,
  AUTH_TOKEN_KEY,
  LEGACY_AUTH_TOKEN_KEY,
} from "@/constants/auth-storage";
import { handleAuthSessionExpired } from "@/utils/authSession";
import { env } from "@/config/env";
import { getUserFacingApiError } from "@/utils/apiError";
import { logout } from "@/redux/slice/authSlice";
import toast from "react-hot-toast";

type AuthStateSlice = { auth: { token: string | null } };

const rawBaseQuery = fetchBaseQuery({
  baseUrl: env.apiBaseUrl,
  timeout: 20_000,
  prepareHeaders: (headers, { getState, endpoint }) => {
    // Dev tunnels answer browser requests with a warning HTML page unless this
    // header is sent; ignored by every other host.
    headers.set("X-Tunnel-Skip-AntiPhishing-Page", "true");
    const authToken =
      (getState() as AuthStateSlice).auth?.token ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem(AUTH_TOKEN_KEY) || localStorage.getItem(LEGACY_AUTH_TOKEN_KEY)
        : null);
    const resetToken =
      typeof localStorage !== "undefined" ? localStorage.getItem(RESET_PASSWORD_TOKEN_KEY) : null;

    if (endpoint === "resetPassword" && resetToken) {
      headers.set("authorization", resetToken);
      headers.set("Authorization", resetToken);
      headers.set("resettoken", resetToken);
    } else if (authToken) {
      const cleanToken = authToken.startsWith("Bearer ") ? authToken.slice(7) : authToken;
      headers.set("authorization", `Bearer ${cleanToken}`);
      headers.set("Authorization", `Bearer ${cleanToken}`);
      headers.set("token", cleanToken);
    }
    return headers;
  },
});

const baseQueryWithAuthHandling: BaseQueryFn<
  string | FetchArgs,
  unknown,
  FetchBaseQueryError,
  {},
  FetchBaseQueryMeta
> = async (args, api, extraOptions) => {
  const result = await rawBaseQuery(args, api, extraOptions);

  if (result.error) {
    const status = result.error.status;
    const errorData = result.error.data as { message?: string } | undefined;
    const url = typeof args === "string" ? args : args.url;

    const isAuthExemptEndpoint =
      url?.includes("/auth/login") ||
      url?.includes("/auth/forgot-password") ||
      url?.includes("/auth/verify-email") ||
      url?.includes("/auth/reset-password") ||
      url?.includes("/auth/resend-otp");

    const state = api.getState() as AuthStateSlice;
    const currentToken =
      state.auth?.token ||
      (typeof localStorage !== "undefined"
        ? localStorage.getItem(AUTH_TOKEN_KEY) || localStorage.getItem(LEGACY_AUTH_TOKEN_KEY)
        : null);

    if (!isAuthExemptEndpoint && currentToken) {
      if (status === 401) {
        // Token expired or invalid session on private routes
        api.dispatch(logout());
        if (baseApi?.util?.resetApiState) {
          api.dispatch(baseApi.util.resetApiState());
        }
        handleAuthSessionExpired({
          reason: errorData?.message || "Session expired. Please log in again.",
        });
      } else if (status === 403 && api.type !== "mutation") {
        // Forbidden on a specific resource: alert user without killing the entire session.
        // Mutations are skipped: the action's own error toast already says it (one toast).
        toast.error(getUserFacingApiError(result.error), { id: "auth-forbidden-toast" });
      }
    }
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: "baseApi",
  baseQuery: baseQueryWithAuthHandling,
  tagTypes: [
    "Auth",
    "Profile",
    "User",
    "Overview",
    "Analytics",
    "LiveTrip",
    "Trips",
    "Drivers",
    "Fleet",
    "Vehicles",
    "Applications",
    "Reports",
    "Notifications",
    "Settings",
    "Faqs",
    "rules",
    "bookings",
    "Payers",
    "Counties",
    "FundingSources",
    "Riders",
    "Facilities",
    "Mobility",
    "CompanySupport",
    "DashboardOverview",
    "all_reports",
    "trip_distribution",
    "Payments",
    "Dispatchers",
    "ActiveTrips",
    "RiderEligibility",
    "DriverDocuments",
    "Roles",
    "NotifySettings",
    "NotifyDeliveries",
    "NotifyPrefs",
  ],
  endpoints: () => ({}),
});
