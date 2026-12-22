import { baseApi } from "../baseApi";
import type { IBooking, IBookingPagination } from "./bookingApi";

export interface IRiderDriverData {
  driverExperience?: string;
  licenseNumber?: string;
  licenseClass?: string;
  expirationDate?: string;
  licenseImage?: string;
}

export interface IPayer {
  _id: string;
  name: string;
  type?: string;
  isActive?: boolean;
}

export interface IRiderCounty {
  _id?: string;
  name?: string;
  payersId?: IPayer | string;
}

export interface IRider {
  _id: string;
  id?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth?: string;
  role?: string;
  driverData?: IRiderDriverData;
  authorizationID?: string;
  accessScope?: string[];
  isBanned?: boolean;
  isAdminVerifiedDriver?: boolean;
  county?: string | IRiderCounty | null;
  homeAddress?: IRiderHomeAddress | null;
  email?: string;
  contact?: string;
  applicationStatus?: string;
  isOnDuty?: boolean;
  trip?: number;
  profile?: string;
  verified?: boolean;
  deviceToken?: string | null;
  fcmToken?: string | null;
  createdAt?: string;
  updatedAt?: string;
  totalRiderAmount?: number;
  totalOrganizationAmount?: number;
  totalAmount?: number;
  isPushNotificationEnabled?: boolean;
  /** 100% free rider: no co-pay, no card needed in the app. */
  isCoPayExempt?: boolean;
  /** Co-pay actually collected (paid bookings), from the rider detail API. */
  paidRiderAmount?: number;
  /** Approved passenger records linked to this rider (rider detail API). */
  eligibility?: IRiderEligibilityLink[];
}

export interface IRiderEligibilityLink {
  _id: string;
  countyId: string;
  fundingSource: string;
  authorizationId: string;
  status: "active" | "suspended" | "revoked" | "expired" | "not_yet_valid";
  validTo?: string | null;
  linkedAt?: string | null;
}

/** Staff edit of a rider (PATCH /user-management/:id). county "" = none. */
export interface IUpdateRiderInput {
  id: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  contact?: string;
  dateOfBirth?: string;
  county?: string;
  authorizationID?: string;
}

export interface IGetRidersQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  searchTerm?: string;
  [key: string]: any;
}

/** Rider counts by status for the whole filtered list (not just one page). */
export interface IRiderStatusCounts {
  active: number;
  suspended: number;
  banned: number;
}

export interface IGetRidersResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  statusCounts?: IRiderStatusCounts;
  data: IRider[];
}

export interface IGetRiderHistoryQueryParams {
  id: string;
  page?: number;
  limit?: number;
}

export interface IGetRiderHistoryResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IBooking[];
}

/** Admin/dispatcher creates a rider (role USER). The server marks it verified
 * and emails a generated password to the rider. */
export interface ICreateRiderInput {
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  contact: string;
  dateOfBirth?: string;
  authorizationID?: string;
  homeAddress?: IRiderHomeAddress;
  isCoPayExempt?: boolean;
  /** County contract (funding source) id. */
  county?: string;
}

/** Passenger home; `coordinates` are [longitude, latitude] (GeoJSON order). */
export interface IRiderHomeAddress {
  address: string;
  coordinates?: [number, number];
}

export interface ICreateRiderResponse {
  success: boolean;
  message: string;
  data: IRider & { credentialsEmailSent?: boolean };
}

const normalizeRidersResponse = (response: any): IGetRidersResponse => {
  const list = Array.isArray(response)
    ? response
    : Array.isArray(response?.data)
      ? response.data
      : Array.isArray(response?.data?.data)
        ? response.data.data
        : [];
  const pagination = response?.pagination || response?.data?.pagination;
  const counts = pagination?.statusCounts;
  const statusCounts: IRiderStatusCounts | undefined =
    counts && typeof counts === "object"
      ? {
          active: Number(counts.active) || 0,
          suspended: Number(counts.suspended) || 0,
          banned: Number(counts.banned) || 0,
        }
      : undefined;
  return {
    success: response?.success !== false,
    message: response?.message || "",
    pagination,
    statusCounts,
    data: list,
  };
};

const normalizeRiderHistoryResponse = (response: any): IGetRiderHistoryResponse => {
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
    message: response?.message || "",
    pagination,
    data: list,
  };
};

export const ridersApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getRiders: builder.query<IGetRidersResponse, IGetRidersQueryParams | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          const searchVal = (params.searchTerm || params.search || "").trim();
          if (searchVal) queryParams.searchTerm = searchVal;
        }
        return {
          url: "/user/riders",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeRidersResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Riders" as const, id: _id })),
              { type: "Riders", id: "LIST" },
            ]
          : [{ type: "Riders", id: "LIST" }],
    }),
    getRiderHistory: builder.query<IGetRiderHistoryResponse, IGetRiderHistoryQueryParams>({
      query: ({ id, page, limit }) => {
        const queryParams: Record<string, string | number> = {};
        if (page != null) queryParams.page = page;
        if (limit != null) queryParams.limit = limit;
        return {
          url: `/dashboard/rider/trip-history/${id}`,
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeRiderHistoryResponse,
      providesTags: (_result, _error, arg) => [
        { type: "Riders", id: `HISTORY-${arg.id}` },
        { type: "bookings", id: "LIST" },
      ],
    }),
    createRider: builder.mutation<ICreateRiderResponse, ICreateRiderInput>({
      query: (body) => ({
        url: "/user-management",
        method: "POST",
        body,
      }),
      // Creating a rider can link an approved-list record (QA-01), so refresh that list too.
      invalidatesTags: [{ type: "Riders", id: "LIST" }, "RiderEligibility"],
    }),
    /** Staff edits a rider's profile, Funding Source and Authorization ID. */
    updateRider: builder.mutation<
      { success: boolean; message: string; data: IRider },
      IUpdateRiderInput
    >({
      query: ({ id, ...body }) => ({
        url: `/user-management/${id}`,
        method: "PATCH",
        body,
      }),
      // A Funding Source / Auth ID / DOB edit links or unlinks approved-list records on the
      // server; without "RiderEligibility" the approved list keeps the old Link icon until reload.
      invalidatesTags: (_result, _error, arg) => [
        { type: "Riders", id: arg.id },
        { type: "Riders", id: "LIST" },
        { type: "User", id: arg.id },
        "RiderEligibility",
      ],
    }),
    /** Turn "100% free" (no co-pay, no card) on or off for a rider. */
    updateRiderCoPayExempt: builder.mutation<
      { success: boolean; message: string; data: Pick<IRider, "_id" | "isCoPayExempt"> },
      { id: string; isCoPayExempt: boolean }
    >({
      query: ({ id, isCoPayExempt }) => ({
        url: `/user-management/${id}/copay-exempt`,
        method: "PATCH",
        body: { isCoPayExempt },
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "Riders", id: arg.id },
        { type: "Riders", id: "LIST" },
        { type: "User", id: arg.id },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetRidersQuery,
  useGetRiderHistoryQuery,
  useCreateRiderMutation,
  useUpdateRiderCoPayExemptMutation,
  useUpdateRiderMutation,
} = ridersApi;
