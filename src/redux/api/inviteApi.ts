import { baseApi } from "../baseApi";

/** Phase 3 invitation audit (GET /user/invites) and revoke. */
export type InviteStatus =
  "queued" | "sent" | "failed" | "accepted" | "revoked" | "superseded" | "expired";

export interface InviteLogRow {
  _id: string;
  user: string;
  email: string;
  kind: "dashboard" | "rider" | "driver";
  roleLabel?: string;
  dataScopeLabel?: string;
  sentByEmail?: string;
  sentByRole?: string;
  status: InviteStatus;
  statusReason?: string;
  expiresAt: string;
  sentAt?: string;
  failedAt?: string;
  acceptedAt?: string;
  revokedAt?: string;
  createdAt: string;
}

export interface InviteLogQuery {
  page?: number;
  limit?: number;
  status?: InviteStatus | "";
  kind?: InviteLogRow["kind"] | "";
  userId?: string;
}

type Pagination = { page: number; limit: number; total: number; totalPage: number };

export const inviteApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getInviteLogs: builder.query<
      { success: boolean; data: InviteLogRow[]; pagination?: Pagination; meta?: Pagination },
      InviteLogQuery
    >({
      query: (params) => ({
        url: "/user/invites",
        params: Object.fromEntries(Object.entries(params).filter(([, v]) => v !== "" && v != null)),
      }),
      providesTags: [{ type: "Dispatchers", id: "INVITES" }],
    }),
    revokeDispatcherInvite: builder.mutation<
      { success: boolean; data: { email: string; revoked: number } },
      string
    >({
      query: (id) => ({ url: `/user/dispatcher/${id}/revoke-invite`, method: "POST" }),
      invalidatesTags: [
        { type: "Dispatchers", id: "INVITES" },
        { type: "Dispatchers", id: "LIST" },
      ],
    }),
  }),
});

export const { useGetInviteLogsQuery, useRevokeDispatcherInviteMutation } = inviteApi;
