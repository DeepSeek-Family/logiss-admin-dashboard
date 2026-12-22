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

/** QA-01 Rev4: a field where the approved record and the rider account differ. */
export interface IEligibilityMismatch {
  field: "authorizationId" | "lastName" | "firstName" | "dateOfBirth" | "phone" | "email" | "fundingSource";
  record: string;
  rider: string;
}

export interface IReconcileCandidate {
  _id: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
  contact?: string;
  dateOfBirth?: string | null;
  authorizationID?: string;
  mismatches: IEligibilityMismatch[];
  linkedToAuthorizationId: string | null;
}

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

/**
 * Approved-record writes can link or unlink a rider account on the server, which changes the
 * rider's list row and detail (payer, Authorization ID, eligibility block). Refresh those too.
 */
const RECORD_WRITE_TAGS = ["RiderEligibility", { type: "Riders", id: "LIST" }, "User"] as const;

export const riderEligibilityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getRiderEligibility: builder.query<ListResponse, ListArgs>({
      query: (params) => ({ url: "/rider-eligibility", params }),
      providesTags: ["RiderEligibility"],
    }),
    createRiderEligibility: builder.mutation<unknown, IEligibilityInput & { countyId: string }>({
      query: (body) => ({ url: "/rider-eligibility", method: "POST", body }),
      invalidatesTags: [...RECORD_WRITE_TAGS],
    }),
    updateRiderEligibility: builder.mutation<unknown, { id: string; body: IEligibilityInput }>({
      query: ({ id, body }) => ({ url: `/rider-eligibility/${id}`, method: "PATCH", body }),
      invalidatesTags: [...RECORD_WRITE_TAGS],
    }),
    changeRiderEligibilityStatus: builder.mutation<
      unknown,
      { id: string; action: EligibilityAction; reason?: string }
    >({
      query: ({ id, ...body }) => ({ url: `/rider-eligibility/${id}/status`, method: "PATCH", body }),
      invalidatesTags: [...RECORD_WRITE_TAGS],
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
      invalidatesTags: (_r, _e, arg) => (arg.commit ? [...RECORD_WRITE_TAGS] : []),
    }),
    getReconcileCandidates: builder.query<
      { data: { candidates: IReconcileCandidate[] } },
      { id: string; search?: string }
    >({
      query: ({ id, search }) => ({
        url: `/rider-eligibility/${id}/candidates`,
        params: search?.trim() ? { search: search.trim() } : undefined,
      }),
      providesTags: ["RiderEligibility"],
    }),
    linkRiderToEligibility: builder.mutation<
      { data: { mismatches: IEligibilityMismatch[] } },
      { id: string; userId: string; reason: string }
    >({
      query: ({ id, ...body }) => ({ url: `/rider-eligibility/${id}/link`, method: "POST", body }),
      // The rider's Funding Source / Authorization ID change too.
      invalidatesTags: [...RECORD_WRITE_TAGS],
    }),
    getRiderApprovedFundingSources: builder.query<{ data: IApprovedFundingSource[] }, string>({
      query: (userId) => ({ url: `/rider-eligibility/rider/${userId}/funding-sources` }),
      providesTags: ["RiderEligibility"],
    }),
  }),
});

export const {
  useGetReconcileCandidatesQuery,
  useLinkRiderToEligibilityMutation,
  useGetRiderEligibilityQuery,
  useCreateRiderEligibilityMutation,
  useUpdateRiderEligibilityMutation,
  useChangeRiderEligibilityStatusMutation,
  useGetRiderEligibilityHistoryQuery,
  useImportRiderEligibilityMutation,
  useGetRiderApprovedFundingSourcesQuery,
} = riderEligibilityApi;
