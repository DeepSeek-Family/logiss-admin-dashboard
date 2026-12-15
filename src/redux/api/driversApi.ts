import { baseApi } from "../baseApi";
import type { IBooking, IBookingPagination } from "./bookingApi";
import {
  buildDriverFormData,
  type ICreateDriverInput,
} from "@/features/drivers/utils/createDriverForm";
import type { ApiVehicleRecord } from "@/features/fleet/utils/vehicleHelpers";

export type { ICreateDriverInput };

export type DriverExperience = "1-3 years" | "4-6 years" | "7-10 years" | "11-15 years";
export type DriverLicenseClass = "A" | "B" | "C";

export interface IDriverData {
  driverExperience?: DriverExperience | string;
  licenseNumber?: string;
  licenseClass?: DriverLicenseClass | string;
  expirationDate?: string;
  licenseImage?: string | string[];
}

export interface IVehicleAssignRecord {
  _id?: string;
  driverId?: string;
  vehicleId?: ApiVehicleRecord | string;
  assignedAt?: string;
  assignedBy?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IDriverUser {
  _id: string;
  id?: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  dateOfBirth?: string;
  role?: string;
  driverData?: IDriverData;
  authorizationID?: string;
  accessScope?: string[];
  isBanned?: boolean;
  isAdminVerifiedDriver?: boolean;
  county?: string;
  email?: string;
  contact?: string;
  applicationStatus?: string;
  rejectionReason?: string;
  infoRequestNote?: string;
  applicationReviewedAt?: string;
  isOnDuty?: boolean;
  trip?: number;
  profile?: string;
  verified?: boolean;
  deviceToken?: string | null;
  fcmToken?: string | null;
  isPushNotificationEnabled?: boolean;
  createdAt?: string;
  updatedAt?: string;
  vehicleAssign?: IVehicleAssignRecord | null;
}

export interface IListQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  [key: string]: any;
}

export interface IDriverListResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IDriverUser[];
}

export type ApplicationStatus = "pending" | "approved" | "rejected" | "info_requested";
/** What a reviewer can decide (the server sets the verified flag itself). */
export type ApplicationDecision = Exclude<ApplicationStatus, "pending">;

export interface IUpdateApplicationStatusPayload {
  id: string;
  applicationStatus: ApplicationDecision;
  /** Required by the server when rejecting; shown to the driver. */
  reason?: string;
  /** Required by the server when asking for more information. */
  note?: string;
}

export interface IUpdateApplicationStatusResponse {
  success: boolean;
  message?: string;
  data?: IDriverUser;
}

export interface ICreateDriverResponse {
  success: boolean;
  message?: string;
  data?: IDriverUser;
}

const normalizeDriverListResponse = (response: any): IDriverListResponse => {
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

export interface IDriverTripHistoryQueryParams {
  id: string;
  page?: number;
  limit?: number;
}

export interface IDriverTripHistoryResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IBooking[];
}

export interface IDutyDuration {
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
  formatted: string;
}

export interface IDutySession {
  startTime: string;
  endTime: string | null;
  duration: IDutyDuration;
}

export interface IDriverDutyLog {
  _id: string;
  driverId: IDriverUser | string;
  date: string;
  isOnDuty: boolean;
  firstStartTime: string;
  lastEndTime: string | null;
  sessions: IDutySession[];
  totalDuration: IDutyDuration;
}

export interface IDriverDutyLogsQueryParams {
  driverId: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface IDriverDutyLogsResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IDriverDutyLog[];
}

export const DRIVER_DUTY_ACTIVE = "/driver-duty/active";

export type ActiveDriverProfile = {
  _id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  email: string;
  contact: string;
  profile?: string;
  isOnDuty?: boolean;
};

export type ActiveDutySession = {
  startTime: string;
  endTime: string | null;
  durationMs: number;
};

export type ActiveDriverDuty = {
  _id: string;
  driverId: ActiveDriverProfile;
  date: string;
  sessions: ActiveDutySession[];
  totalDurationMs: number;
  isOnDuty: true;
  createdAt: string;
  updatedAt: string;
};

export type ActiveDriversQuery = {
  page?: number;
  limit?: number;
  sort?: string;
  date?: string;
  driverId?: string;
};

export type PaginationMeta = IBookingPagination;

export type ActiveDriversResponse = {
  success: boolean;
  message: string;
  pagination: PaginationMeta;
  data: ActiveDriverDuty[];
};

const normalizeDriverDutyLogsResponse = (response: any): IDriverDutyLogsResponse => {
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.data?.data)
      ? response.data.data
      : [];
  return {
    success: response?.success !== false,
    message: response?.message || "",
    pagination: response?.pagination || response?.data?.pagination,
    data: list,
  };
};

const normalizeActiveDriversResponse = (response: any): ActiveDriversResponse => {
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.data?.data)
      ? response.data.data
      : [];
  return {
    success: response?.success !== false,
    message: response?.message || "",
    pagination: response?.pagination || response?.data?.pagination,
    data: list,
  };
};

const normalizeDriverTripHistoryResponse = (response: any): IDriverTripHistoryResponse => {
  const list = Array.isArray(response?.data)
    ? response.data
    : Array.isArray(response?.data?.data)
      ? response.data.data
      : [];
  return {
    success: response?.success !== false,
    message: response?.message || "",
    pagination: response?.pagination || response?.data?.pagination,
    data: list,
  };
};

export const driversApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDriverApplications: builder.query<IDriverListResponse, IListQueryParams | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          if (params.search) queryParams.search = params.search;
        }
        return {
          url: "/user/driver-applications",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeDriverListResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Applications" as const, id: _id })),
              { type: "Applications", id: "LIST" },
            ]
          : [{ type: "Applications", id: "LIST" }],
    }),
    getDrivers: builder.query<IDriverListResponse, IListQueryParams | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          const searchTerm = params.searchTerm || params.search;
          if (searchTerm) queryParams.searchTerm = searchTerm;
        }
        return {
          url: "/applications/drivers",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeDriverListResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Drivers" as const, id: _id })),
              { type: "Drivers", id: "LIST" },
            ]
          : [{ type: "Drivers", id: "LIST" }],
    }),
    getDriverDutyLogs: builder.query<IDriverDutyLogsResponse, IDriverDutyLogsQueryParams>({
      query: ({ driverId, from, to, page, limit }) => {
        const queryParams: Record<string, string | number> = { driverId };
        if (from) queryParams.from = from;
        if (to) queryParams.to = to;
        if (page != null) queryParams.page = page;
        if (limit != null) queryParams.limit = limit;
        return {
          url: "/driver-duty/logs",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeDriverDutyLogsResponse,
      providesTags: (_result, _error, arg) => [{ type: "Drivers", id: `DUTY-${arg.driverId}` }],
    }),
    getAllActiveDrivers: builder.query<ActiveDriversResponse, ActiveDriversQuery | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          if (params.sort) queryParams.sort = params.sort;
          if (params.date) queryParams.date = params.date;
          if (params.driverId) queryParams.driverId = params.driverId;
        }
        return {
          url: DRIVER_DUTY_ACTIVE,
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeActiveDriversResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({
                type: "Drivers" as const,
                id: `DUTY-ACTIVE-${_id}`,
              })),
              { type: "Drivers", id: "ACTIVE" },
            ]
          : [{ type: "Drivers", id: "ACTIVE" }],
    }),
    getDriverTripHistory: builder.query<IDriverTripHistoryResponse, IDriverTripHistoryQueryParams>({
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
      transformResponse: normalizeDriverTripHistoryResponse,
      providesTags: (_result, _error, arg) => [
        { type: "Drivers", id: `HISTORY-${arg.id}` },
        { type: "bookings", id: "LIST" },
      ],
    }),
    updateApplicationStatus: builder.mutation<
      IUpdateApplicationStatusResponse,
      IUpdateApplicationStatusPayload
    >({
      query: ({ id, applicationStatus, reason, note }) => ({
        url: `/applications/${id}`,
        method: "PATCH",
        body: {
          applicationStatus,
          ...(applicationStatus === "rejected" ? { reason } : {}),
          ...(applicationStatus === "info_requested" ? { note } : {}),
        },
      }),
      invalidatesTags: (_result, _error, arg) => [
        { type: "Applications", id: arg.id },
        { type: "Applications", id: "LIST" },
        { type: "Drivers", id: "LIST" },
      ],
    }),
    createDriver: builder.mutation<ICreateDriverResponse, ICreateDriverInput>({
      query: (body) => ({
        url: "/user/driver",
        method: "POST",
        body: buildDriverFormData(body),
      }),
      invalidatesTags: [
        { type: "Drivers", id: "LIST" },
        { type: "Applications", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetDriverApplicationsQuery,
  useGetDriversQuery,
  useGetDriverDutyLogsQuery,
  useGetAllActiveDriversQuery,
  useGetDriverTripHistoryQuery,
  useUpdateApplicationStatusMutation,
  useCreateDriverMutation,
} = driversApi;
