import { baseApi } from "../baseApi";

export type EligibilityStatus = "active" | "suspended" | "revoked" | "expired";
export type EffectiveEligibilityStatus = EligibilityStatus | "not_yet_valid";

export interface IRiderEligibility {
  _id: string;
  countyId: string;
  authorizationId: string;
  firstName?: string;
  lastName: string;
  dateOfBirth?: string;
  phone?: string;
  email?: string;
  address?: string;
  status: EligibilityStatus;
  effectiveStatus: EffectiveEligibilityStatus;
  validFrom?: string;
  validTo?: string;
  notes?: string;
  linkedUserId?: { _id: string; firstName?: string; lastName?: string; email?: string; contact?: string } | null;
  linkedAt?: string | null;
  source: "import" | "manual";
  createdAt?: string;
  updatedAt?: string;
}

export interface IEligibilityInput {
  authorizationId?: string;
  firstName?: string;
  lastName?: string;
  dateOfBirth?: string;
  phone?: string;
  email?: string;
  address?: string;
  validFrom?: string;
  validTo?: string;
  notes?: string;
}

export interface IEligibilityImportRow {
  row: number;
  authorizationId: string;
  firstName: string;
  lastName: string;
  dateOfBirth: string;
  status: string;
  validTo: string;
  errors: string[];
  action: "create" | "update" | "unchanged" | "error";
}

export interface IEligibilityImportResult {
  fundingSource: string;
  headers: string[];
  mapped: Record<string, string>;
  missingColumns: string[];
  committed: boolean;
  summary: { total: number; create: number; update: number; unchanged: number; error: number; linked?: number };
  rows: IEligibilityImportRow[];
}

export interface IEligibilityHistory {
  at: string;
  by?: { firstName?: string; lastName?: string; role?: string } | null;
  action: string;
  from?: string;
  to?: string;
  reason?: string;
}

export interface IApprovedFundingSource {
  countyId: string;
  name: string;
  authorizationId: string;
  validTo: string | null;
}

export type EligibilityAction = "suspend" | "revoke" | "reactivate" | "expire" | "unlink";

type ListArgs = {
  countyId: string;
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
};

type ListResponse = {
  data: { rows: IRiderEligibility[]; counts: Partial<Record<EligibilityStatus, number>> };
  pagination?: { page: number; limit: number; total: number; totalPage: number };
};

export const riderEligibilityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getRiderEligibility: builder.query<ListResponse, ListArgs>({
      query: (params) => ({ url: "/rider-eligibility", params }),
      providesTags: ["RiderEligibility"],
    }),
    createRiderEligibility: builder.mutation<unknown, IEligibilityInput & { countyId: string }>({
      query: (body) => ({ url: "/rider-eligibility", method: "POST", body }),
      invalidatesTags: ["RiderEligibility"],
    }),
    updateRiderEligibility: builder.mutation<unknown, { id: string; body: IEligibilityInput }>({
      query: ({ id, body }) => ({ url: `/rider-eligibility/${id}`, method: "PATCH", body }),
      invalidatesTags: ["RiderEligibility"],
    }),
    changeRiderEligibilityStatus: builder.mutation<
      unknown,
      { id: string; action: EligibilityAction; reason?: string }
    >({
      query: ({ id, ...body }) => ({ url: `/rider-eligibility/${id}/status`, method: "PATCH", body }),
      invalidatesTags: ["RiderEligibility"],
    }),
    getRiderEligibilityHistory: builder.query<{ data: IEligibilityHistory[] }, string>({
      query: (id) => ({ url: `/rider-eligibility/${id}/history` }),
      providesTags: ["RiderEligibility"],
    }),
    importRiderEligibility: builder.mutation<
      { data: IEligibilityImportResult },
      { countyId: string; file: File; commit: boolean }
    >({
      query: ({ countyId, file, commit }) => {
        const formData = new FormData();
        formData.append("countyId", countyId);
        formData.append("commit", commit ? "true" : "false");
        formData.append("file", file);
        return { url: "/rider-eligibility/import", method: "POST", body: formData };
      },
      invalidatesTags: (_r, _e, arg) => (arg.commit ? ["RiderEligibility"] : []),
    }),
    getRiderApprovedFundingSources: builder.query<{ data: IApprovedFundingSource[] }, string>({
      query: (userId) => ({ url: `/rider-eligibility/rider/${userId}/funding-sources` }),
      providesTags: ["RiderEligibility"],
    }),
  }),
});

export const {
  useGetRiderEligibilityQuery,
  useCreateRiderEligibilityMutation,
  useUpdateRiderEligibilityMutation,
  useChangeRiderEligibilityStatusMutation,
  useGetRiderEligibilityHistoryQuery,
  useImportRiderEligibilityMutation,
  useGetRiderApprovedFundingSourcesQuery,
} = riderEligibilityApi;
