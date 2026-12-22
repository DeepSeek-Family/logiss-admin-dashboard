import { baseApi } from "../baseApi";
import type { IBookingPagination } from "./bookingApi";

/**
 * QA-17 data scope: which Funding Sources' data a staff user sees.
 * `all: true` (or missing) = every Funding Source.
 */
export interface IDataScope {
  all: boolean;
  /** Organizations (payers): every Funding Source they pay for. */
  payerIds?: string[];
  /** Single Funding Sources. */
  countyIds?: string[];
  /** Records with no Funding Source. */
  includePrivatePay?: boolean;
}

export const ALL_DATA_SCOPE: IDataScope = {
  all: true,
  payerIds: [],
  countyIds: [],
  includePrivatePay: false,
};

export interface IDispatcher {
  _id: string;
  id?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  contact?: string;
  role?: string;
  accessScope?: string[];
  /** QA-17: assigned role (populated). */
  roleId?: { _id: string; name: string; isActive?: boolean; permissions?: string[] } | null;
  /** QA-18: ["DISPATCHER"] when a rider/driver account also has dashboard access. */
  extraRoles?: string[];
  dataScope?: IDataScope;
  /** Phase 3: only `enabled` is ever sent. */
  mfa?: { enabled?: boolean };
  dateOfBirth?: string;
  isBanned?: boolean;
  isAdminVerifiedDriver?: boolean;
  applicationStatus?: string;
  isOnDuty?: boolean;
  trip?: number;
  profile?: string;
  verified?: boolean;
  fcmToken?: string | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface IGetDispatchersQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  [key: string]: any;
}

export interface IGetDispatchersResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IDispatcher[];
}

export interface ICreateDispatcherInput {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  contact?: string;
  /** QA-17: a role, or (old way) the pages they may open. */
  roleId?: string;
  accessScope?: string[];
  /** QA-18: the email is a rider/driver account; add dashboard access to it. */
  assignExisting?: boolean;
  dataScope?: IDataScope;
}

export interface ICreateDispatcherResponse {
  success: boolean;
  message?: string;
  data?: IDispatcher;
}

const normalizeDispatchersResponse = (response: any): IGetDispatchersResponse => {
  const list = Array.isArray(response)
    ? response
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response?.data?.data)
        ? response.data.data
        : [];
  const pagination = response?.pagination || response?.data?.pagination;
  return {
    success: response?.success !== false,
    message: response?.message || "Dispatcher list retrieved successfully",
    pagination,
    data: list,
  };
};

export const dispatcherManagementApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDispatchers: builder.query<IGetDispatchersResponse, IGetDispatchersQueryParams | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          if (params.search) queryParams.search = params.search;
        }
        return {
          url: "/user/dispatcher",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeDispatchersResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Dispatchers" as const, id: _id })),
              { type: "Dispatchers", id: "LIST" },
            ]
          : [{ type: "Dispatchers", id: "LIST" }],
    }),
    createDispatcher: builder.mutation<ICreateDispatcherResponse, ICreateDispatcherInput>({
      query: (body) => ({
        url: "/user/dispatcher",
        method: "POST",
        body,
      }),
      // Roles: the new user counts in their role's user count.
      invalidatesTags: [
        { type: "Dispatchers", id: "LIST" },
        { type: "Roles", id: "LIST" },
      ],
    }),
    updateDispatcher: builder.mutation<
      ICreateDispatcherResponse,
      { id: string; body: Partial<ICreateDispatcherInput> }
    >({
      query: ({ id, body }) => ({
        url: `/user/dispatcher/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Dispatchers", id: arg.id },
        { type: "Dispatchers", id: "LIST" },
      ],
    }),
    /** QA-17: set a role (roleId) or a page list (PATCH /user/dispatcher/:id/access). */
    updateDispatcherAccess: builder.mutation<
      { success: boolean; message?: string },
      {
        id: string;
        roleId?: string | null;
        accessScope?: string[];
        dataScope?: IDataScope;
        /** Not sent: the chosen role, so the Users list can show it before the refetch lands. */
        role?: NonNullable<IDispatcher["roleId"]>;
      }
    >({
      query: ({ id, roleId, accessScope, dataScope }) => ({
        url: `/user/dispatcher/${id}/access`,
        method: "PATCH",
        body: { roleId, ...(accessScope ? { accessScope } : {}), ...(dataScope ? { dataScope } : {}) },
      }),
      // Show the new access in the Users list right away; the invalidation below still refetches.
      async onQueryStarted(
        { id, roleId, accessScope, role, dataScope },
        { dispatch, queryFulfilled },
      ) {
        const patch = dispatch(
          patchDispatcherInList(id, (d) => {
            if (dataScope) d.dataScope = dataScope;
            if (roleId) d.roleId = role ?? d.roleId;
            else {
              d.roleId = null;
              if (accessScope) d.accessScope = accessScope;
            }
          }),
        );
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      },
      invalidatesTags: (_r, _e, arg) => [
        { type: "Dispatchers", id: arg.id },
        { type: "Dispatchers", id: "LIST" },
        { type: "Roles", id: "LIST" },
      ],
    }),
    /** Replace a dispatcher's page access (PATCH /user/dispatcher/:id/routes). */
    updateDispatcherRoutes: builder.mutation<
      { success: boolean; message?: string },
      { id: string; accessScope: string[] }
    >({
      query: ({ id, accessScope }) => ({
        url: `/user/dispatcher/${id}/routes`,
        method: "PATCH",
        body: { accessScope },
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Dispatchers", id: arg.id },
        { type: "Dispatchers", id: "LIST" },
      ],
    }),
    /** New single-use invitation link by email (POST /user/dispatcher/:id/resend-invite). */
    resendDispatcherInvite: builder.mutation<
      { success: boolean; message?: string; data?: { email: string; expiresInHours: number } },
      string
    >({
      query: (id) => ({
        url: `/user/dispatcher/${id}/resend-invite`,
        method: "POST",
      }),
      invalidatesTags: [{ type: "Dispatchers", id: "INVITES" }],
    }),
    /** QA-18: take dashboard access from a rider/driver; their app account stays. */
    removeDashboardAccess: builder.mutation<{ success: boolean; message?: string }, string>({
      query: (id) => ({
        url: `/user/dispatcher/${id}/dashboard-access`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, id) => [
        { type: "Dispatchers", id },
        { type: "Dispatchers", id: "LIST" },
        { type: "Roles", id: "LIST" },
      ],
    }),
    deleteDispatcher: builder.mutation<{ success: boolean; message?: string }, string>({
      query: (id) => ({
        url: `/user/dispatcher/${id}`,
        method: "DELETE",
      }),
      invalidatesTags: (_r, _e, id) => [
        { type: "Dispatchers", id },
        { type: "Dispatchers", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

/**
 * Update one user in the Users page's cached list (the no-argument `getDispatchers()` query),
 * so a save shows right away instead of after the refetch. Dispatch the returned action.
 */
export const patchDispatcherInList = (id: string, update: (d: IDispatcher) => void) =>
  dispatcherManagementApi.util.updateQueryData("getDispatchers", undefined, (draft) => {
    const row = draft.data?.find((d) => (d._id || d.id) === id);
    if (row) update(row);
  });

export const {
  useGetDispatchersQuery,
  useLazyGetDispatchersQuery,
  useCreateDispatcherMutation,
  useUpdateDispatcherMutation,
  useUpdateDispatcherRoutesMutation,
  useUpdateDispatcherAccessMutation,
  useResendDispatcherInviteMutation,
  useRemoveDashboardAccessMutation,
  useDeleteDispatcherMutation,
} = dispatcherManagementApi;
