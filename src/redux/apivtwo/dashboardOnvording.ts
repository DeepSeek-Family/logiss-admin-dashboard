import { baseApi } from "../baseApi";
import type { IBooking } from "../api/bookingApi";

export interface ITripDistributionMonth {
  month: string;
  oneWayTrips: number;
  roundTripTrips: number;
}

export interface IReportUser {
  _id: string;
  id?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  email?: string;
}

export interface IIncidentReportTrip {
  _id: string;
  userId?: IReportUser | string;
  pickupLocation?: string | number;
  dropOffLocation?: string | number;
  stopAddress?: string | number;
  tripNote?: string;
  internalPrivateNote?: string;
  tripType?: string;
  tripReason?: string;
  passengerSeats?: number;
  programContext?: string;
  serviceDate?: string;
  appointmentTime?: string;
  pickupTime?: string;
  returnTime?: string;
  recurringBooking?: boolean;
  selectedDate?: string[];
  endDate?: string;
  bookingStatus?: string;
  /** Legacy alias of `passengerCoPay` on old rows. */
  price?: number;
  passengerCoPay?: number;
  organizationContribution?: number;
  totalPrice?: number;
}

export type ReportResolutionStatus = "pending" | "approved" | "rejected";

/** Body for POST /reports. `reportedBy` is set by the server from the token. */
export interface ICreateReportBody {
  tripId: string;
  /** The rider or driver the report is about. */
  userId: string;
  reason: string;
  internalNote?: string;
  assignedUserId?: string;
  category?: ReportCategory;
  severity?: ReportSeverity;
  /** ISO instant. */
  occurredAt?: string;
  evidence?: string;
  outcome?: string;
}

export type ReportCategory =
  | "safety"
  | "complaint"
  | "conduct"
  | "vehicle"
  | "medical"
  | "other";
export type ReportSeverity = "low" | "medium" | "high";

export interface IUpdateReportStatusBody {
  category?: ReportCategory;
  severity?: ReportSeverity;
  occurredAt?: string;
  evidence?: string;
  outcome?: string;
  assignedUserId?: string;
  reportStatus?: ReportResolutionStatus;
  internalNote?: string;
}

export interface IIncidentReport {
  _id: string;
  userId?: IReportUser | string;
  assignedUserId?: IReportUser | string;
  reportStatus: string;
  /** API category label (e.g. "Reckless or unsafe driving") */
  documents: string;
  reportedBy?: IReportUser | string;
  tripId?: IIncidentReportTrip | string | null;
  reason?: string;
  internalNote?: string;
  category?: ReportCategory;
  severity?: ReportSeverity;
  occurredAt?: string;
  evidence?: string;
  outcome?: string;
  /** Set by the server from the category and the Funding Source's rule. */
  respondBy?: string;
  createdAt: string;
  updatedAt?: string;
}

export interface IReportsPagination {
  total: number;
  limit: number;
  page: number;
  totalPage: number;
}

export interface IReportsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  reportStatus?: string;
  tripType?: string;
}

export interface IReportsListResponse {
  success?: boolean;
  message?: string;
  pagination?: IReportsPagination;
  data: IIncidentReport[];
}

const normalizeTripDistribution = (
  response: ITripDistributionMonth[] | { data?: ITripDistributionMonth[] },
): ITripDistributionMonth[] => {
  if (Array.isArray(response)) return response;
  return Array.isArray(response?.data) ? response.data : [];
};

const normalizeReportsListResponse = (response: unknown): IReportsListResponse => {
  if (Array.isArray(response)) {
    return {
      data: response,
      pagination: {
        total: response.length,
        limit: response.length || 10,
        page: 1,
        totalPage: 1,
      },
    };
  }

  const body = response as Record<string, unknown> | null | undefined;
  const nested = body?.data as Record<string, unknown> | IIncidentReport[] | undefined;

  let list: IIncidentReport[] = [];
  if (Array.isArray(body?.data)) {
    list = body.data as IIncidentReport[];
  } else if (Array.isArray(nested)) {
    list = nested as IIncidentReport[];
  } else if (nested && typeof nested === "object" && "_id" in nested) {
    list = [nested as unknown as IIncidentReport];
  } else if (body && typeof body === "object" && "_id" in body) {
    list = [body as unknown as IIncidentReport];
  }

  const pagination =
    (body?.pagination as IReportsPagination | undefined) ||
    (nested && !Array.isArray(nested)
      ? (nested as { pagination?: IReportsPagination }).pagination
      : undefined);

  return {
    success: body?.success as boolean | undefined,
    message: body?.message as string | undefined,
    pagination,
    data: list,
  };
};

export const DASHBOARD_PENDING_BOOKINGS = "/dashboard/pending-bookings";

export type RecentPendingBooking = IBooking;

export type RecentPendingBookingsResponse = {
  success: boolean;
  message: string;
  data: RecentPendingBooking[];
};

export interface IActiveTripsListResponse {
  success?: boolean;
  message?: string;
  pagination?: IReportsPagination;
  data: IBooking[];
}

const normalizeActiveTripsListResponse = (response: unknown): IActiveTripsListResponse => {
  if (Array.isArray(response)) {
    return {
      data: response as IBooking[],
      pagination: {
        total: response.length,
        limit: response.length || 10,
        page: 1,
        totalPage: 1,
      },
    };
  }

  const body = response as Record<string, unknown> | null | undefined;
  const list = Array.isArray(body?.data) ? (body.data as IBooking[]) : [];

  return {
    success: body?.success as boolean | undefined,
    message: body?.message as string | undefined,
    pagination: body?.pagination as IReportsPagination | undefined,
    data: list,
  };
};

const normalizeReport = (
  response: IIncidentReport | { data?: IIncidentReport },
): IIncidentReport => {
  if (
    response &&
    typeof response === "object" &&
    "data" in response &&
    response.data &&
    typeof response.data === "object"
  ) {
    return response.data;
  }
  return response as IIncidentReport;
};

export const dashboardOnvordingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getDashboardOverview: builder.query<any, void>({
      query: () => "/dashboard/admin/dashboard-overview",
      providesTags: ["DashboardOverview"],
    }),
    getDashboardAnalytics: builder.query<ITripDistributionMonth[], void>({
      query: () => "/dashboard/admin/trip-distribution",
      transformResponse: normalizeTripDistribution,
      providesTags: ["trip_distribution"],
    }),
    getAllReports: builder.query<IReportsListResponse, IReportsQueryParams | void>({
      query: (params) => {
        const queryParams: Record<string, string | number> = {};
        if (params && typeof params === "object") {
          if (params.page != null) queryParams.page = params.page;
          if (params.limit != null) queryParams.limit = params.limit;
          if (params.search?.trim()) queryParams.search = params.search.trim();
          if (params.reportStatus?.trim()) queryParams.reportStatus = params.reportStatus.trim();
          if (params.tripType?.trim()) queryParams.tripType = params.tripType.trim();
        }
        return {
          url: "/reports",
          method: "GET",
          params: queryParams,
        };
      },
      transformResponse: normalizeReportsListResponse,
      providesTags: (result) =>
        result?.data?.length
          ? [
              ...result.data.map(({ _id }) => ({
                type: "all_reports" as const,
                id: _id,
              })),
              { type: "all_reports", id: "LIST" },
            ]
          : [{ type: "all_reports", id: "LIST" }],
    }),
    getSingleReport: builder.query<IIncidentReport, string>({
      query: (id) => `/reports/${id}`,
      transformResponse: normalizeReport,
      providesTags: (_result, _error, id) => [{ type: "all_reports", id }],
    }),
    createReport: builder.mutation<IIncidentReport, ICreateReportBody>({
      query: (body) => ({
        url: "/reports",
        method: "POST",
        body,
      }),
      transformResponse: normalizeReport,
      invalidatesTags: [{ type: "all_reports", id: "LIST" }],
    }),
    updateReportStatus: builder.mutation<
      IIncidentReport,
      { id: string; body: IUpdateReportStatusBody }
    >({
      query: ({ id, body }) => ({
        url: `/reports/${id}`,
        method: "PATCH",
        body,
      }),
      transformResponse: normalizeReport,
      invalidatesTags: (_result, _error, { id }) => [
        { type: "all_reports", id },
        { type: "all_reports", id: "LIST" },
      ],
    }),

    getActiveTrips: builder.query<IActiveTripsListResponse, void>({
      query: () => ({
        url: "/dashboard/active-trips",
        method: "GET",
      }),
      transformResponse: normalizeActiveTripsListResponse,
      providesTags: (result) =>
        result?.data?.length
          ? [
              ...result.data.map(({ _id }) => ({
                type: "ActiveTrips" as const,
                id: _id,
              })),
              { type: "ActiveTrips", id: "LIST" },
            ]
          : [{ type: "ActiveTrips", id: "LIST" }],
    }),

    getRecentPendingBookings: builder.query<RecentPendingBookingsResponse, void>({
      query: () => ({
        url: DASHBOARD_PENDING_BOOKINGS,
        method: "GET",
      }),
      providesTags: (result) =>
        result?.data?.length
          ? [
              ...result.data.map(({ _id }) => ({
                type: "bookings" as const,
                id: _id,
              })),
              { type: "bookings", id: "PENDING_RECENT" },
              { type: "bookings", id: "LIST" },
            ]
          : [
              { type: "bookings", id: "PENDING_RECENT" },
              { type: "bookings", id: "LIST" },
            ],
    }),
  }),
});

export const {
  useGetDashboardOverviewQuery,
  useGetDashboardAnalyticsQuery,
  useGetAllReportsQuery,
  useGetSingleReportQuery,
  useCreateReportMutation,
  useUpdateReportStatusMutation,
  useGetActiveTripsQuery,
  useGetRecentPendingBookingsQuery,
} = dashboardOnvordingApi;
