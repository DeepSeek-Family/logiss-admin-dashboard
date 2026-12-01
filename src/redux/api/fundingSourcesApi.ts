import { baseApi } from "../baseApi";
import type { FundingSourceOrgType } from "@/features/fundingSourceSetup/buildContractFormData";

export interface IFundingSource {
  _id: string;
  name: string;
  type: FundingSourceOrgType;
  programName?: string;
  description?: string;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  defaultCountyId?: string | null;
  /** 100% free: riders under this source pay no co-pay (no Stripe, no card). */
  isFullyCovered?: boolean;
  status?: boolean;
  isDeleted?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface IFundingSourceBody {
  name: string;
  type: FundingSourceOrgType;
  programName?: string;
  description?: string;
  effectiveFrom?: string | null;
  effectiveUntil?: string | null;
  defaultCountyId?: string | null;
  isFullyCovered?: boolean;
  status?: boolean;
}

export type FundingAuthorizationStatus = "active" | "used" | "revoked";

export interface IFundingAuthorization {
  _id: string;
  fundingSourceId: string;
  code: string;
  status: FundingAuthorizationStatus;
  assignedUserId?: {
    _id: string;
    firstName?: string;
    middleName?: string;
    lastName?: string;
    email?: string;
  } | null;
  usedAt?: string | null;
  expiresAt?: string | null;
  note?: string;
  createdAt?: string;
}

export interface IFundingAuthorizationSummary {
  active: number;
  used: number;
  revoked: number;
  total: number;
}

export interface IFundingAuthorizationList {
  items: IFundingAuthorization[];
  summary: IFundingAuthorizationSummary;
  pagination: { page: number; limit: number; total: number; totalPage: number };
}

export interface IFundingAuthorizationListArgs {
  fundingSourceId: string;
  page?: number;
  limit?: number;
  search?: string;
  status?: FundingAuthorizationStatus | "";
}

export interface IAddFundingAuthorizationsResult {
  added: number;
  duplicates: string[];
  invalid: string[];
}

const EMPTY_SUMMARY: IFundingAuthorizationSummary = { active: 0, used: 0, revoked: 0, total: 0 };

export interface IFundingSourcesResponse {
  success: boolean;
  message?: string;
  data: IFundingSource[];
}

export interface IFundingSourceMutationResponse {
  success: boolean;
  message?: string;
  data?: IFundingSource;
}

const normalizeList = <T>(response: unknown): T[] =>
  Array.isArray(response)
    ? response
    : Array.isArray((response as { data?: unknown })?.data)
      ? ((response as { data: T[] }).data)
      : [];

const unwrapOne = (response: unknown): IFundingSource | undefined => {
  const raw = (response as { data?: unknown })?.data ?? response;
  if (raw && typeof raw === "object" && "_id" in (raw as object)) {
    return raw as IFundingSource;
  }
  return undefined;
};

export const fundingSourcesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getFundingSources: builder.query<IFundingSourcesResponse, void>({
      query: () => ({ url: "/funding-sources", method: "GET" }),
      transformResponse: (response: any): IFundingSourcesResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: normalizeList<IFundingSource>(response),
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "FundingSources" as const, id: _id })),
              { type: "FundingSources", id: "LIST" },
            ]
          : [{ type: "FundingSources", id: "LIST" }],
    }),
    createFundingSource: builder.mutation<IFundingSourceMutationResponse, IFundingSourceBody>({
      query: (body) => ({
        url: "/funding-sources",
        method: "POST",
        body,
      }),
      transformResponse: (response: any): IFundingSourceMutationResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: unwrapOne(response),
      }),
      invalidatesTags: [{ type: "FundingSources", id: "LIST" }],
    }),
    updateFundingSource: builder.mutation<
      IFundingSourceMutationResponse,
      { id: string; body: Partial<IFundingSourceBody> }
    >({
      query: ({ id, body }) => ({
        url: `/funding-sources/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: (response: any): IFundingSourceMutationResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: unwrapOne(response),
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "FundingSources", id: arg.id },
        { type: "FundingSources", id: "LIST" },
      ],
    }),
    /** Removes the source; the server also turns off its county contracts. */
    deleteFundingSource: builder.mutation<unknown, string>({
      query: (id) => ({ url: `/funding-sources/${id}`, method: "DELETE" }),
      invalidatesTags: (_r, _e, id) => [
        { type: "FundingSources", id },
        { type: "FundingSources", id: "LIST" },
        { type: "Counties", id: "LIST" },
      ],
    }),
    getFundingSource: builder.query<IFundingSource | undefined, string>({
      query: (id) => ({ url: `/funding-sources/${id}`, method: "GET" }),
      transformResponse: (response: unknown) => unwrapOne(response),
      providesTags: (_r, _e, id) => [{ type: "FundingSources", id }],
    }),

    getFundingAuthorizations: builder.query<
      IFundingAuthorizationList,
      IFundingAuthorizationListArgs
    >({
      query: ({ fundingSourceId, page = 1, limit = 10, search, status }) => ({
        url: `/funding-sources/${fundingSourceId}/authorizations`,
        method: "GET",
        params: {
          page,
          limit,
          ...(search?.trim() ? { search: search.trim() } : {}),
          ...(status ? { status } : {}),
        },
      }),
      transformResponse: (response: any): IFundingAuthorizationList => ({
        items: response?.data?.items ?? [],
        summary: response?.data?.summary ?? EMPTY_SUMMARY,
        pagination: response?.pagination ?? { page: 1, limit: 10, total: 0, totalPage: 0 },
      }),
      providesTags: (_r, _e, arg) => [
        { type: "FundingAuthorizations", id: arg.fundingSourceId },
      ],
    }),
    addFundingAuthorizations: builder.mutation<
      IAddFundingAuthorizationsResult,
      { fundingSourceId: string; codes: string[]; expiresAt?: string | null; note?: string }
    >({
      query: ({ fundingSourceId, ...body }) => ({
        url: `/funding-sources/${fundingSourceId}/authorizations`,
        method: "POST",
        body,
      }),
      transformResponse: (response: any): IAddFundingAuthorizationsResult => ({
        added: response?.data?.added ?? 0,
        duplicates: response?.data?.duplicates ?? [],
        invalid: response?.data?.invalid ?? [],
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "FundingAuthorizations", id: arg.fundingSourceId },
      ],
    }),
    updateFundingAuthorization: builder.mutation<
      unknown,
      {
        fundingSourceId: string;
        authorizationId: string;
        body: { status?: "active" | "revoked"; note?: string; expiresAt?: string | null };
      }
    >({
      query: ({ fundingSourceId, authorizationId, body }) => ({
        url: `/funding-sources/${fundingSourceId}/authorizations/${authorizationId}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "FundingAuthorizations", id: arg.fundingSourceId },
      ],
    }),
    deleteFundingAuthorization: builder.mutation<
      unknown,
      { fundingSourceId: string; authorizationId: string }
    >({
      query: ({ fundingSourceId, authorizationId }) => ({
        url: `/funding-sources/${fundingSourceId}/authorizations/${authorizationId}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "FundingAuthorizations", id: arg.fundingSourceId },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetFundingSourcesQuery,
  useCreateFundingSourceMutation,
  useUpdateFundingSourceMutation,
  useDeleteFundingSourceMutation,
  useGetFundingSourceQuery,
  useGetFundingAuthorizationsQuery,
  useAddFundingAuthorizationsMutation,
  useUpdateFundingAuthorizationMutation,
  useDeleteFundingAuthorizationMutation,
} = fundingSourcesApi;
