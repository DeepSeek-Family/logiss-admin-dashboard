import { baseApi } from "../baseApi";
import {
  FILE_EXPORT_FALLBACK_NAMES,
  requestFileExport,
  type FileExportType,
} from "@/utils/fileExportDownload";
import { buildQueryParams } from "./bookingQueryParams";

export interface IBookingUser {
  _id: string;
  firstName: string;
  middleName?: string;
  lastName: string;
  profile?: string;
  id?: string;
  /** Staff lists only (QA 2026-12-19): phone and date of birth. */
  contact?: string;
  dateOfBirth?: string;
}

export interface IMobilityRequirement {
  _id: string;
  name: string;
  price: number;
  icon?: string;
  status?: boolean;
  creator?: string;
  __v?: number;
}

export interface IBookingDriver {
  _id: string;
  firstName: string;
  lastName: string;
  profile?: string;
  id?: string;
}

export interface IBookingCountyPayerRef {
  _id?: string;
  name?: string;
  title?: string;
  payerName?: string;
  type?: string;
}

export interface IBookingCountyRef {
  _id: string;
  payersId?: IBookingCountyPayerRef | string;
  countyName?: string;
  name?: string;
}

export interface IBookingPricingLeg {
  leg?: string;
  zone?: string;
  billingClass?: string;
  priceMethod?: string;
  straightLineMileage?: number | null;
  calculatedRouteMileage?: number | null;
  billingMileage?: number | null;
  billingMileageSource?: string;
  fundingSourceCharge?: number;
  passengerCoPay?: number;
}

export interface IBooking {
  _id: string;
  userId?: IBookingUser | string;
  pickupLocation: string | number;
  dropOffLocation: string | number;
  stopAddress?: string | number;
  mobilityRequirements?: IMobilityRequirement | string;
  tripNote?: string;
  internalPrivateNote?: string;
  tripType: "round-trip" | "one-way" | string;
  tripReason?: string;
  passengerSeats?: number;
  payerSource?: IPayerSource | string;
  countyId?: IBookingCountyRef | string;
  programContext?: string;
  serviceDate?: string;
  appointmentTime?: string;
  pickupTime?: string;
  returnTime?: string;
  recurringBooking?: boolean;
  selectedDate?: string[];
  endDate?: string;
  driverId?: IBookingDriver | string;
  vehicleId?: string;
  bookingStatus?:
    "pending" | "assigned" | "in-progress" | "confirmed" | "completed" | "cancelled" | string;
  recurringBatchId?: string;
  /** Super-admin-only display status (always "completed"); absent for other roles. */
  adminStatus?: string;
  /**
   * Legacy response-only alias of `passengerCoPay` (rider apps / old rows).
   * The admin never sends or stores it.
   */
  price?: number;
  /** Rider pays this only. */
  passengerCoPay?: number;
  /** Funding source / county charge — the full FS amount, copay is not subtracted. */
  organizationContribution?: number;
  /** `organizationContribution + passengerCoPay`. */
  totalPrice?: number;
  isApproved?: string;
  paymentStatus?: string;
  billingMileageSource?: string;
  pricingLegs?: IBookingPricingLeg[];
  /** Miles measured from the driver's GPS; for comparison, never priced. */
  actualGpsMileage?: number | null;
  gpsMileageNote?: string | null;
  /** Co-pay held on the rider's card for an approved trip. */
  copayHold?: { status: string; amount: number; reason?: string | null } | null;
  cancellationOutcome?: string;
  noShowOutcome?: string;
  /** Why the trip was cancelled / declined (staff). */
  cancellationReason?: string;
  noShowReason?: string;
  createdAt?: string;
  updatedAt?: string;
  driverArrivedAt?: string;
  driverPicupAt?: string;
  driverDropOffAt?: string;
  /** QA 2026-12-22 (§4): canonical trip number, e.g. "LOGISS-30D8E3". */
  tripNumber?: string;
  /** "manual" = staff typed it (kept on route / appointment change). */
  pickupTimeSource?: PickupTimeSource;
  /** Null until a driver with a vehicle is assigned. Absent on older servers. */
  vehicle?: IBookingVehicle | null;
  /** Bumped on every assign / unassign. */
  assignSeq?: number;
  __v?: number;
}

export type PickupTimeSource = "suggested" | "manual";

export interface IBookingVehicle {
  make?: string | null;
  model?: string | null;
  color?: string | null;
  plate?: string | null;
}

export interface IBookingPagination {
  total: number;
  limit: number;
  page: number;
  totalPage: number;
}

export interface IGetAllBookingsResponse {
  success: boolean;
  message: string;
  pagination?: IBookingPagination;
  data: IBooking[];
}

export interface ISingleBookingResponse {
  success: boolean;
  message: string;
  data: IBooking;
  /** Mutations only (QA 2026-12-22): shown as lines in the one action toast. */
  warnings?: string[];
}

export interface IScheduleOnboardingData {
  todayTotalTrips: number;
  todayAssignedStatusTrips: number;
  todayInProgressStatusTrips: number;
  todayCompletedStatusTrips: number;
  todayCancelledStatusTrips: number;
}

export interface IScheduleOnboardingResponse {
  success: boolean;
  message: string;
  data: IScheduleOnboardingData;
}

export interface IPayerSource {
  _id: string;
  name?: string;
  title?: string;
  payerName?: string;
  status?: boolean;
  [key: string]: any;
}

export interface IPayersListResponse {
  success: boolean;
  message?: string;
  data: IPayerSource[];
}

export interface ICalculateBookingPriceBody {
  pickupLocation: [number, number];
  dropOffLocation: [number, number];
  stopAddress?: [number, number];
  /** Optional when `countyId` is set — server resolves the contract from the county. */
  payerSource?: string;
  tripType: string;
  mobilityRequirements: string;
  countyId: string;
  /** Used for contract rules (auth / monthly limit / trip reason). */
  userId?: string;
  serviceDate?: string;
  /** With serviceDate, enables the funding source's advance-booking-hours check. */
  pickupTime?: string;
  tripReason?: string;
  passengerSeats?: number;
  adminOverride?: boolean;
  adminOverrideReason?: string;
  /** Driving miles of the route picked on the booking map, per leg. */
  selectedRouteMiles?: ISelectedRouteMiles;
}

/** Driving miles of the route picked on the booking map. `return` only for round trips. */
export interface ISelectedRouteMiles {
  outbound?: number;
  return?: number;
}

/**
 * Quote from `POST /booking/calculate-price`.
 * The three fare fields are the same ones a booking stores:
 * `totalPrice = organizationContribution + passengerCoPay`.
 */
export interface ICalculatedBookingPrice {
  /** Rider pays this only. */
  passengerCoPay: number;
  /** Funding source / county charge — the full FS amount, copay is not subtracted. */
  organizationContribution: number;
  /** `organizationContribution + passengerCoPay`. */
  totalPrice: number;
  /** Engine name for `organizationContribution` (includes any companion fee). */
  fundingSourceCharge?: number;
  priceMethod: string;
  countyId: string;
  /** Zone of the outbound leg. */
  zone: string;
  /** One entry per billable leg (round trip = outbound + return). */
  legs?: IBookingPricingLeg[];
  /** Miles the contract billed on, after source selection and rounding. */
  billingMileage?: number;
  billingMileageSource?: string;
  calculatedRouteMileage?: number | null;
  actualGpsMileage?: number | null;
  straightLineMileage?: number;
  cancellationOutcome?: string;
  noShowOutcome?: string;
  /** Same value as `passengerCoPay`. */
  zoneCoPay?: number;
  /** Total billing miles — a distance, not a dollar amount, despite the name. */
  milesPrice?: number;
  /** Always 0: mobility is priced through the billing class, not as an add-on. */
  mobilityTotalPrice?: number;
}

export interface ICalculateBookingPriceResponse {
  success: boolean;
  message: string;
  data: ICalculatedBookingPrice;
}

/** One of a passenger's recent addresses (GET /recent-addresses/:userId). */
export interface IRecentAddress {
  _id?: string;
  address: string;
  /** [lng, lat] */
  location: number[];
  lastUsedAt?: string;
  useCount?: number;
  /** false: the server doubts this point belongs to this address (look the text up instead). */
  locationTrusted?: boolean;
}

export interface ICreateBookingPayload {
  userId: string;
  /** Staff only: book past a funding-source rule (e.g. minimum notice); needs a reason. */
  adminOverride?: boolean;
  adminOverrideReason?: string;
  pickupLocation: number[] | number;
  dropOffLocation: number[] | number;
  stopAddress?: number[] | number;
  /** Address text as picked (saved for the passenger's recent addresses). */
  pickupAddress?: string;
  dropOffAddress?: string;
  stopAddressText?: string;
  mobilityRequirements?: string;
  tripNote?: string;
  internalPrivateNote?: string;
  tripType?: "round-trip" | "one-way" | string;
  tripReason?: string;
  passengerSeats?: number;
  /** Optional when `countyId` is set — server resolves payer from the county. */
  payerSource?: string;
  programContext?: string;
  serviceDate?: string;
  appointmentTime?: string;
  pickupTime?: string;
  returnTime?: string;
  recurringBooking?: boolean;
  selectedDate?: string[];
  endDate?: string;
  /** Optional — booking can be created without a driver and assigned later. */
  driverId?: string;
  vehicleId?: string;
  /** Driving miles of the route picked on the booking map, per leg. */
  selectedRouteMiles?: ISelectedRouteMiles;
  /** "manual" when staff typed the pickup time, "suggested" when they kept the suggestion. */
  pickupTimeSource?: PickupTimeSource;
  /** Cancel / no-show: optional staff note (max 500), saved on the audit entry. */
  note?: string;
  [key: string]: any;
}

export interface IGetBookingsQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  searchTerm?: string;
  /** Filter bookings by county id (all booking lists, trip history, export, schedule). */
  countyId?: string;
  status?: string;
  bookingStatus?: string;
  serviceDate?: string;
  startDate?: string;
  endDate?: string;
  driverId?: string;
  sort?: string;
  /** When true, only bookings without a driver (`/booking/approved?unassign=true`). */
  unassign?: boolean;
  /** Only what Auto-Assign would pick up: today and tomorrow, no waiting Will Call return. */
  autoAssign?: boolean;
  /** "pending": only Will Call returns dispatch has not scheduled yet. */
  willCall?: "pending";
  [key: string]: any;
}

export type TripHistoryExportType = FileExportType;

export interface ITripHistoryExportField {
  header: string;
  key: string;
}

export type RiderCallOutcome = "reached" | "voicemail" | "no_answer" | "retry";

type DaySummaryPerson = { _id: string; firstName?: string; lastName?: string } | null;
export interface IDaySummaryTrip {
  _id: string;
  serviceDate: string;
  pickupTime?: string;
  bookingStatus: string;
  isApproved?: string;
  legRole?: string;
  userId?: DaySummaryPerson;
  driverId?: DaySummaryPerson;
  countyId?: { _id: string; name?: string } | null;
}
export interface IDaySummary {
  date: string;
  total: number;
  counts: { status: string; count: number }[];
  trips: IDaySummaryTrip[];
  /** Trips an alert named that were removed or are outside the viewer's data. */
  hidden: number;
}

export interface ITripHistoryExportFieldsResponse {
  success: boolean;
  message: string;
  data: ITripHistoryExportField[];
}

export interface IExportTripHistoryArgs extends IGetBookingsQueryParams {
  type: FileExportType;
  fields: string[];
  bookingIds?: string[];
  /** The funding source's own report (needs one countyId); `fields` is ignored. */
  countyReport?: boolean;
}

const normalizeBookingsResponse = (response: any): IGetAllBookingsResponse => {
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

/** Lists and counts that change when a whole series changes. */
const SERIES_TAGS = [
  { type: "bookings" as const },
  { type: "ActiveTrips" as const, id: "LIST" },
  "DashboardOverview" as const,
];

export const bookingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    /** One booking (opened from a notification link: /bookings?bookingId=…). */
    /** The passenger's recent addresses, newest first (dashboard booking form). */
    getRecentAddresses: builder.query<IRecentAddress[], string>({
      query: (userId) => ({
        url: `/recent-addresses/${encodeURIComponent(userId)}`,
        method: "GET",
      }),
      transformResponse: (response: { data?: IRecentAddress[] }) =>
        Array.isArray(response?.data) ? response.data : [],
      providesTags: (_r, _e, userId) => [{ type: "bookings", id: `recent-${userId}` }],
    }),
    getBookingById: builder.query<ISingleBookingResponse, string>({
      query: (id) => ({
        url: `/booking/${encodeURIComponent(id)}`,
        method: "GET",
      }),
      providesTags: (_result, _error, id) => [{ type: "bookings", id }],
    }),
    getAllBookings: builder.query<IGetAllBookingsResponse, IGetBookingsQueryParams | void>({
      query: (params) => ({
        url: "/booking",
        method: "GET",
        params: buildQueryParams(params),
      }),
      transformResponse: normalizeBookingsResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "bookings" as const, id: _id })),
              { type: "bookings", id: "LIST" },
            ]
          : [{ type: "bookings", id: "LIST" }],
    }),
    getAllAssignedBookings: builder.query<IGetAllBookingsResponse, IGetBookingsQueryParams | void>({
      query: (params) => ({
        url: "/booking/approved",
        method: "GET",
        params: buildQueryParams(params),
      }),
      transformResponse: normalizeBookingsResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "bookings" as const, id: _id })),
              { type: "bookings", id: "LIST" },
            ]
          : [{ type: "bookings", id: "LIST" }],
    }),

    getAllTripHistory: builder.query<IGetAllBookingsResponse, IGetBookingsQueryParams | void>({
      query: (params) => ({
        url: "/booking/history",
        method: "GET",
        params: buildQueryParams(params),
      }),
      transformResponse: normalizeBookingsResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "bookings" as const, id: _id })),
              { type: "bookings", id: "LIST" },
            ]
          : [{ type: "bookings", id: "LIST" }],
    }),

    getTripHistoryExportFields: builder.query<ITripHistoryExportFieldsResponse, void>({
      query: () => ({
        url: "/booking/history/export-fields",
        method: "GET",
      }),
      transformResponse: (response: unknown): ITripHistoryExportFieldsResponse => {
        const payload = response as {
          success?: boolean;
          message?: string;
          data?: unknown;
        };
        const seen = new Set<string>();
        const fields = Array.isArray(payload?.data)
          ? payload.data.filter((field): field is ITripHistoryExportField => {
              if (!field || typeof field !== "object") return false;
              const candidate = field as Partial<ITripHistoryExportField>;
              if (
                typeof candidate.header !== "string" ||
                !candidate.header.trim() ||
                typeof candidate.key !== "string" ||
                !candidate.key.trim() ||
                seen.has(candidate.key)
              ) {
                return false;
              }
              seen.add(candidate.key);
              return true;
            })
          : [];
        return {
          success: payload?.success !== false,
          message: payload?.message || "",
          data: fields,
        };
      },
      keepUnusedDataFor: 300,
    }),

    exportTripHistory: builder.mutation<null, IExportTripHistoryArgs>({
      queryFn: async (
        { type, fields, bookingIds, countyReport, ...filters },
        _api,
        _extraOptions,
        baseQuery,
      ) =>
        requestFileExport(baseQuery as unknown as (args: Record<string, unknown>) => unknown, {
          url: "/booking/history/export",
          params: {
            ...buildQueryParams(filters),
            ...(countyReport ? { countyReport: "true" } : {}),
          },
          type,
          fallbackFileName: FILE_EXPORT_FALLBACK_NAMES.tripHistory[type],
          method: "POST",
          body: {
            type,
            fields,
            ...(bookingIds?.length ? { bookingIds } : {}),
          },
        }),
    }),

    getAllPayers: builder.query<IPayersListResponse, void>({
      query: () => ({
        url: "/payers",
        method: "GET",
      }),
      transformResponse: (response: any): IPayersListResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: Array.isArray(response)
          ? response
          : Array.isArray(response?.data)
            ? response.data
            : [],
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Payers" as const, id: _id })),
              { type: "Payers", id: "LIST" },
            ]
          : [{ type: "Payers", id: "LIST" }],
    }),
    /** Live contract-rule check (real geofence zone) — never throws on violations. */
    checkBookingRules: builder.mutation<
      { success: boolean; message?: string; data: IBookingRulesCheck },
      IBookingRulesCheckBody
    >({
      query: (body) => ({
        url: "/booking/check-rules",
        method: "POST",
        body,
      }),
    }),
    /** QA 2026-12-19: what a cancel / no-show of this trip would charge now. */
    getCancelPreview: builder.query<ICancelPreview, string>({
      query: (id) => ({ url: `/booking/${id}/cancel-preview`, method: "GET" }),
      transformResponse: (r: { data: ICancelPreview }) => r.data,
      keepUnusedDataFor: 0,
    }),
    /** The other leg and the recurring trips linked to a booking, with each cancel fee. */
    getBookingSeries: builder.query<IBookingSeriesTrip[], string>({
      query: (id) => ({ url: `/booking/${id}/series`, method: "GET" }),
      transformResponse: (r: { data?: { trips?: IBookingSeriesTrip[] } }) =>
        Array.isArray(r?.data?.trips) ? r.data.trips : [],
      keepUnusedDataFor: 0,
    }),
    cancelBookingSeries: builder.mutation<
      ISeriesActionResponse,
      {
        id: string;
        scope: BookingSeriesScope;
        bookingIds: string[];
        cancellationReason: string;
        note?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `/booking/${id}/series-cancel`,
        method: "POST",
        body: { ...body, bookingStatus: "cancelled" },
      }),
      invalidatesTags: SERIES_TAGS,
    }),
    updateBookingSeriesTimes: builder.mutation<
      ISeriesActionResponse,
      {
        id: string;
        scope: "future" | "series";
        bookingIds: string[];
        pickupTime?: string;
        appointmentTime?: string;
      }
    >({
      query: ({ id, ...body }) => ({ url: `/booking/${id}/series-times`, method: "POST", body }),
      invalidatesTags: SERIES_TAGS,
    }),
    extendBookingSeries: builder.mutation<
      ISeriesActionResponse,
      { id: string; endDate: string; excludeDates?: string[] }
    >({
      query: ({ id, ...body }) => ({ url: `/booking/${id}/series-extend`, method: "POST", body }),
      invalidatesTags: SERIES_TAGS,
    }),
    /** The columns of one funding source's own report (Funding Source Setup → Reporting). */
    getCountyReportFields: builder.query<ICountyReportFields, string>({
      query: (countyId) => ({
        url: "/booking/history/county-report-fields",
        method: "GET",
        params: { countyId },
      }),
      transformResponse: (r: { data: ICountyReportFields }) => r.data,
      keepUnusedDataFor: 0,
    }),
    /** One service day (or the trips an alert named): count per status and the trips. */
    getDaySummary: builder.query<IDaySummary, { date: string; ids?: string[] }>({
      query: ({ date, ids }) => ({
        url: "/booking/day-summary",
        method: "GET",
        params: { date, ...(ids?.length ? { ids: ids.join(",") } : {}) },
      }),
      transformResponse: (r: { data: IDaySummary }) => r.data,
      providesTags: [{ type: "bookings", id: "LIST" }],
    }),
    /** How a call to the rider went: one line in the trip's activity. */
    logRiderCall: builder.mutation<
      unknown,
      { id: string; outcome: RiderCallOutcome; note?: string }
    >({
      query: ({ id, ...body }) => ({ url: `/booking/${id}/call-log`, method: "POST", body }),
      invalidatesTags: (_r, error, { id }) =>
        error
          ? []
          : [
              { type: "bookings", id },
              { type: "bookings", id: "LIST" },
            ],
    }),
    /** How many of the filtered (or ticked) trips the funding source report will hold. */
    getCountyReportCount: builder.query<
      { filtered: number; included: number },
      IGetBookingsQueryParams & { bookingIds?: string[] }
    >({
      query: ({ bookingIds, ...filters }) => ({
        url: "/booking/history/county-report-count",
        method: "POST",
        body: { ...buildQueryParams(filters), ...(bookingIds?.length ? { bookingIds } : {}) },
      }),
      transformResponse: (r: { data: { filtered: number; included: number } }) => r.data,
      keepUnusedDataFor: 0,
    }),
    /** Which of these column names a funding source report can fill. */
    checkCountyReportColumns: builder.query<
      { columns: { name: string; known: boolean }[]; available: string[] },
      string[]
    >({
      query: (columns) => ({
        url: "/booking/history/county-report-check",
        method: "POST",
        body: { columns },
      }),
      transformResponse: (r: {
        data: { columns: { name: string; known: boolean }[]; available: string[] };
      }) => r.data,
    }),
    /** Conflicts / off duty / no vehicle, asked before an assign is saved (reads only). */
    getAssignCheck: builder.query<
      { warnings: string[]; needsReason?: boolean },
      { id: string; driverId: string }
    >({
      query: ({ id, driverId }) => ({
        url: `/booking/${id}/assign-check`,
        method: "GET",
        params: { driverId },
      }),
      transformResponse: (r: { data?: { warnings?: string[]; needsReason?: boolean } }) => ({
        needsReason: r?.data?.needsReason === true,
        warnings: Array.isArray(r?.data?.warnings) ? r.data.warnings : [],
      }),
      keepUnusedDataFor: 0,
    }),
    /** Suggested pickup = appointment − driving time (traffic) − arrival buffer. */
    suggestPickup: builder.mutation<
      { success: boolean; message?: string; data: IPickupSuggestion },
      IPickupSuggestionBody
    >({
      query: (body) => ({
        url: "/booking/suggest-pickup",
        method: "POST",
        body,
      }),
    }),
    calculateBookingPrice: builder.mutation<
      ICalculateBookingPriceResponse,
      ICalculateBookingPriceBody
    >({
      query: (body) => ({
        url: "/booking/calculate-price",
        method: "POST",
        body,
      }),
    }),

    manualCreateBooking: builder.mutation<ISingleBookingResponse, ICreateBookingPayload>({
      query: (body) => ({
        url: "/booking",
        method: "POST",
        body,
      }),
      invalidatesTags: (_r, _e, body) => [
        { type: "bookings", id: "LIST" },
        { type: "Riders", id: "LIST" },
        // The passenger's recent addresses now include this trip's.
        { type: "bookings", id: `recent-${body.userId}` },
        // Dashboard / Operations trip counts.
        { type: "ActiveTrips", id: "LIST" },
        "DashboardOverview",
        "trip_distribution",
      ],
    }),

    updateBooking: builder.mutation<
      ISingleBookingResponse,
      { id: string; payload: Partial<ICreateBookingPayload> | Record<string, any> }
    >({
      query: ({ id, payload }) => ({
        url: `/booking/${id}`,
        method: "PATCH",
        body: payload,
      }),
      // The single booking too, so an open popup shows the new status.
      invalidatesTags: (_result, _error, { id }) => [
        { type: "bookings", id: "LIST" },
        { type: "bookings", id },
        { type: "Riders", id: "LIST" },
        // Approve / decline / cancel change the Dashboard and Operations trip counts.
        { type: "ActiveTrips", id: "LIST" },
        "DashboardOverview",
        "trip_distribution",
      ],
    }),

    /** What Auto-Assign would do, with the reason for each driver. Saves nothing. */
    previewBulkAssign: builder.mutation<
      { success: boolean; data: IBulkAssignPreview },
      IBulkAssignBody
    >({
      query: (body) => ({ url: "/booking/bulk-assign-preview", method: "POST", body }),
    }),
    /** Assigns the previewed drivers (runs on a server worker). */
    bulkAssignDrivers: builder.mutation<
      { success: boolean; message: string; data: IBulkAssignResult; warnings?: string[] },
      IBulkAssignBody | void
    >({
      query: (body) => ({
        url: `/booking/bulk-assign`,
        method: "POST",
        body: body || {},
      }),
      invalidatesTags: [
        { type: "bookings", id: "LIST" },
        { type: "Drivers", id: "ACTIVE" },
      ],
    }),

    scheduleBooking: builder.query<IGetAllBookingsResponse, IGetBookingsQueryParams | void>({
      query: (params) => ({
        url: `/bookings/schedule`,
        method: "GET",
        params: buildQueryParams(params),
      }),
      transformResponse: normalizeBookingsResponse,
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "bookings" as const, id: _id })),
              { type: "bookings", id: "LIST" },
            ]
          : [{ type: "bookings", id: "LIST" }],
    }),

    getScheduleOnboarding: builder.query<IScheduleOnboardingResponse, void>({
      query: () => ({
        url: `/bookings/schedule/onboarding`,
        method: "GET",
      }),
      providesTags: [{ type: "bookings", id: "LIST" }],
    }),
  }),
  overrideExisting: false,
});

export interface ICancelFee {
  passengerCoPay: number;
  organizationContribution: number;
  totalPrice: number;
  freeCancel: boolean;
  hoursBeforePickup: number | null;
  freeWindowHours: number | null;
}

/** both = the two legs of one date; future = this and later dates; series = all. */
export type BookingSeriesScope = "both" | "future" | "series";

/** GET /booking/:id/series: only trips that have not started. */
export interface IBookingSeriesTrip {
  id: string;
  tripNumber: string;
  legRole: "outbound" | "return" | null;
  serviceDate: string;
  pickupTime: string;
  appointmentTime: string | null;
  bookingStatus: string;
  scopes: BookingSeriesScope[];
  cancelFee: { passengerCoPay: number; organizationContribution: number; totalPrice: number };
}

export interface ISeriesActionResponse {
  success: boolean;
  message: string;
  warnings?: string[];
}

export interface ICountyReportFields {
  templateName: string;
  configured: boolean;
  /** `known: false` = the app has no value for this column; it is exported empty. */
  columns: { name: string; known: boolean }[];
}

/** GET /booking/:id/cancel-preview */
export interface ICancelPreview {
  cancel: ICancelFee;
  noShow: ICancelFee;
  /** QA 2026-12-22: the county's rules as plain sentences; absent on older servers. */
  rules?: { cancel?: string[]; noShow?: string[] };
  /** QA 23 Dec 2026: trips this cancel leaves open; absent on older servers. */
  related?: {
    linkedLeg: {
      tripNumber: string;
      legRole: string | null;
      serviceDate: string | null;
      pickupTime: string | null;
    } | null;
    seriesOpenCount: number;
  };
}

export interface IPickupSuggestionBody {
  pickupLocation: [number, number];
  dropOffLocation: [number, number];
  stopAddress?: [number, number];
  countyId?: string;
  userId?: string;
  serviceDate: string;
  appointmentTime: string;
  /** QA 2026-12-19: minutes of the route picked on the map; the suggestion uses them. */
  routeDurationMinutes?: number;
}

export interface IPickupSuggestion {
  countyId: string;
  zone: "inside" | "outside";
  appointmentTime: string;
  /** "1:30 PM" */
  pickupTime: string;
  /** "13:30" — value for <input type="time"> */
  pickupTime24: string;
  driveMinutes: number;
  distanceMiles: number;
  arrivalBufferMinutes: number;
  minimumNoticeHours: number;
  latestBookingAt: string | null;
  latestBookingLabel: string | null;
  meetsMinimumNotice: boolean;
  /** True when the suggested pickup time is already over (business time). */
  pickupInPast?: boolean;
  /** QA 2026-12-19: "selected_route" = the picked route's minutes; "estimate" = traffic estimate. */
  durationSource?: "selected_route" | "estimate";
}

export interface IBookingRulesCheckBody {
  pickupLocation: [number, number];
  dropOffLocation: [number, number];
  stopAddress?: [number, number];
  countyId: string;
  userId?: string;
  serviceDate?: string;
  /** With serviceDate, enables the funding source's advance-booking-hours check. */
  pickupTime?: string;
  tripReason?: string;
  passengerSeats?: number;
}

export interface IBookingRulesCheck {
  countyId: string;
  zone: "inside" | "outside";
  violations: string[];
  allowAdminOverride: boolean;
}

export interface IBulkAssignBody {
  bookingIds?: string[];
  driverIds?: string[];
  countyId?: string;
  /** The preview staff confirmed; the server assigns nothing else. */
  shown?: { bookingId: string; driverId: string }[];
}

export interface IBulkAssignPreview {
  totalBookings: number;
  totalDrivers: number;
  assignments: {
    bookingId: string;
    tripNumber: string;
    serviceDate: string;
    pickupTime: string;
    driverId: string;
    driverName: string;
    emptyMiles: number | null;
    reason: string;
  }[];
  skipped: { bookingId: string; tripNumber: string; reason: string }[];
}

export interface IBulkAssignResult {
  totalBookings: number;
  totalDrivers: number;
  assigned: number;
  skipped: string[];
  assignments: { bookingId: string; driverId: string; driverName: string }[];
}

export const {
  useGetBookingByIdQuery,
  useGetRecentAddressesQuery,
  useBulkAssignDriversMutation,
  usePreviewBulkAssignMutation,
  useGetAllBookingsQuery,
  useGetAllPayersQuery,
  useCalculateBookingPriceMutation,
  useCheckBookingRulesMutation,
  useSuggestPickupMutation,
  useGetCancelPreviewQuery,
  useGetBookingSeriesQuery,
  useCancelBookingSeriesMutation,
  useUpdateBookingSeriesTimesMutation,
  useExtendBookingSeriesMutation,
  useGetCountyReportFieldsQuery,
  useGetDaySummaryQuery,
  useLogRiderCallMutation,
  useGetCountyReportCountQuery,
  useCheckCountyReportColumnsQuery,
  useLazyGetAssignCheckQuery,
  useManualCreateBookingMutation,
  useUpdateBookingMutation,
  useGetAllAssignedBookingsQuery,
  useGetAllTripHistoryQuery,
  useGetTripHistoryExportFieldsQuery,
  useExportTripHistoryMutation,
  useScheduleBookingQuery,
  useGetScheduleOnboardingQuery,
} = bookingApi;
