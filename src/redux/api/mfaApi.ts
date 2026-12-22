import { baseApi } from "../baseApi";

/** Phase 3: authenticator-app MFA for dashboard staff (POST /auth/mfa/*). */
export interface MfaSession {
  role?: string;
  accessToken?: string;
  refreshToken?: string;
  recoveryCodesLeft?: number;
  [key: string]: unknown;
}

export interface MfaStatus {
  enabled: boolean;
  enabledAt: string | null;
  recoveryCodesLeft: number;
  required: boolean;
}

type Envelope<T> = { success: boolean; message?: string; data: T };

export const mfaApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** Login step 2: the code (or a recovery code) for the token from /auth/login. */
    mfaVerify: builder.mutation<Envelope<MfaSession>, { mfaToken: string; code: string }>({
      query: (body) => ({ url: "/auth/mfa/verify", method: "POST", body }),
      invalidatesTags: ["Auth", "Profile", "User"],
    }),
    getMfaStatus: builder.query<Envelope<MfaStatus>, void>({
      query: () => ({ url: "/auth/mfa/status" }),
      providesTags: ["Auth"],
    }),
    /** Setup step 1: secret for the app. `mfaToken` when setting up during login. */
    mfaSetup: builder.mutation<
      Envelope<{ secret: string; otpauthUrl: string }>,
      { mfaToken?: string } | void
    >({
      query: (body) => ({ url: "/auth/mfa/setup", method: "POST", body: body ?? {} }),
    }),
    /** Setup step 2: first code turns MFA on; returns recovery codes (and a session at login). */
    mfaEnable: builder.mutation<
      Envelope<MfaSession & { recoveryCodes: string[] }>,
      { code: string; mfaToken?: string }
    >({
      query: (body) => ({ url: "/auth/mfa/enable", method: "POST", body }),
      invalidatesTags: ["Auth"],
    }),
    mfaDisable: builder.mutation<Envelope<{ enabled: false }>, { code: string }>({
      query: (body) => ({ url: "/auth/mfa/disable", method: "POST", body }),
      invalidatesTags: ["Auth"],
    }),
    mfaRecoveryCodes: builder.mutation<Envelope<{ recoveryCodes: string[] }>, { code: string }>({
      query: (body) => ({ url: "/auth/mfa/recovery-codes", method: "POST", body }),
      invalidatesTags: ["Auth"],
    }),
    /** Super Admin: clear someone's MFA (lost phone). */
    mfaReset: builder.mutation<Envelope<{ reset: true }>, string>({
      query: (userId) => ({ url: `/auth/mfa/reset/${userId}`, method: "POST" }),
      invalidatesTags: [{ type: "Dispatchers", id: "LIST" }],
    }),
  }),
});

export const {
  useMfaVerifyMutation,
  useGetMfaStatusQuery,
  useMfaSetupMutation,
  useMfaEnableMutation,
  useMfaDisableMutation,
  useMfaRecoveryCodesMutation,
  useMfaResetMutation,
} = mfaApi;
