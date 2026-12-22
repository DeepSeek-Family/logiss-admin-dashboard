import { baseApi } from "../baseApi";
import type { PayerType } from "@/features/cms/constants/payerTypes";

export type { PayerType };

export type FacilityType = "hospital" | "clinic" | "program" | "nursingHome" | "other";

export interface IPayer {
  _id: string;
  name: string;
  type: PayerType;
  isActive?: boolean;
  __v?: number;
}

export interface IPayerBody {
  name: string;
  type: PayerType;
  isActive?: boolean;
}

export type CountyPriceMethod = "flat_rate" | "per_mile" | "mileage_based";

export interface IMileageBasedPrice {
  starting_mileage?: number;
  first_miles_price?: number;
  per_mile_price?: number;
}

export interface ICountyPayerRef {
  _id: string;
  name?: string;
  type?: string;
  isActive?: boolean;
}

export interface ICountyGeoJSON {
  type?: string;
  coordinates?: unknown;
}

export interface ICountyZoneClassRate {
  passenger_copay?: number;
  billingClass?: string;
  [key: string]: unknown;
}

export interface ICountyZonePricingSide {
  passenger_copay?: number;
  classRates?: ICountyZoneClassRate[];
  [key: string]: unknown;
}

export interface ICountyZonePricing {
  inside?: ICountyZonePricingSide;
  outside?: ICountyZonePricingSide;
}

export interface ICountyGeofence {
  name?: string;
  isActive?: boolean;
  geometry?: {
    type?: string;
    coordinates?: unknown;
  };
}

export interface ICountyPricingRule {
  ruleName?: string;
  billingClass?: string;
  area?: "inside" | "outside" | "both";
  method?: string;
  flatRate?: number;
  includedMiles?: number;
  baseRate?: number;
  additionalMileRate?: number;
  brackets?: Array<{ from?: number; to?: number | null; amount?: number }>;
}

export interface ICounty {
  _id: string;
  payersId?: ICountyPayerRef | string;
  fundingSourceId?: string | { _id?: string } | null;
  coversAreasGeoJSON?: ICountyGeoJSON | null;
  /** Contract display name when using Funding Source Contract payload. */
  name?: string;
  countyName?: string;
  programName?: string;
  organizationType?: string;
  description?: string;
  geofences?: ICountyGeofence[];
  priceMethod?: CountyPriceMethod | string;
  flat_rate_price?: number;
  starting_fare?: number;
  first_miles_price?: number;
  per_mile_price?: number;
  mileage_based_price?: IMileageBasedPrice[] | IMileageBasedPrice;
  /** Funding tariff — not passenger copay. */
  insidePrice?: number;
  /** Funding tariff — not passenger copay. */
  outsidePrice?: number;
  passengerCopayInside?: number;
  passengerCopayOutside?: number;
  authorizeCopayAtBooking?: boolean;
  captureCopayAfterCompletedTrip?: boolean;
  mileageRounding?: string;
  /** Decimal places billing miles are rounded to (0 = whole miles). */
  mileagePrecision?: number;
  mileageRoundingRules?: { mode: string; miles?: number | null }[];
  mileageSource?: string;
  zonePricing?: ICountyZonePricing;
  pricingRules?: ICountyPricingRule[];
  mobilityBillingMap?: {
    /** Mobility `_id` — the pricing engine resolves the billing class by this id. */
    mobilityId?: string | { _id?: string } | null;
    spaceType?: string;
    billingClass?: string;
    status?: "enabled" | "disabled";
  }[];
  eligibility?: {
    authorizationIdRequired?: boolean;
    monthlyTripLimit?: number;
    dailyTripLimit?: number;
    allowAdminOverride?: boolean;
    eligibilityNotes?: string;
  };
  programRules?: {
    extraStopsAllowed?: boolean;
    companionsAllowed?: boolean;
    maximumCompanions?: number;
    companionCharge?: number;
    advanceBookingHoursInside?: number;
    advanceBookingHoursOutside?: number;
    arrivalBufferMinutes?: number;
    gpsArrivalToleranceMeters?: number;
    minReturnGapMinutes?: number;
    tripReasons?: Array<{
      name?: string;
      inside?: string;
      outside?: string;
      maxMiles?: number | null;
    }>;
  };
  cancellationNoShow?: {
    freeCancellationWindowHours?: number;
    lateCancellationPassenger?: number;
    lateCancellationFundingSource?: number;
    noShowPassenger?: number;
    noShowFundingSource?: number;
  };
  reporting?: {
    templateName?: string;
    columns?: string[];
    complaintResponseDeadlineHours?: number;
    safetyIncidentReportingDeadlineHours?: number;
  };
  effectiveFrom?: string | null;
  effectiveTo?: string | null;
  timezone?: string | null;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ICountiesResponse {
  success: boolean;
  message?: string;
  data: ICounty[];
}

/** Picker row — name only. Never carries geofences or rate cards. */
export interface ICountyName {
  _id: string;
  name?: string;
  isActive?: boolean;
  /** IANA time zone of the program (empty = server default). */
  timezone?: string;
  /** Linked payer — needed for booking create/quote without loading the payer list. */
  payersId?: string;
  /**
   * Allowed trip-reason names from `programRules.tripReasons`.
   * `undefined` = not loaded; `[]` = contract has none configured.
   */
  tripReasons?: string[];
  /** True when the list response included programRules.tripReasons. */
  tripReasonsLoaded?: boolean;
  /** Full per-reason rules (inside/outside permission, max miles). */
  tripReasonRules?: ICountyTripReasonRule[];
  /** Program rules the booking form checks before quoting (mirrors backend contract rules). */
  extraStopsAllowed?: boolean;
  companionsAllowed?: boolean;
  maximumCompanions?: number | null;
  /** Least minutes between appointment and return pickup (default 30). */
  minReturnGapMinutes?: number;
}

export interface ICountyTripReasonRule {
  name: string;
  inside: "allowed" | "blocked";
  outside: "allowed" | "blocked";
  maxMiles?: number | null;
}

export interface ICountyNamesResponse {
  success: boolean;
  message?: string;
  data: ICountyName[];
}

export interface ICountyMutationResponse {
  success: boolean;
  message?: string;
  data?: ICounty | ICounty[];
}

export interface ISaveCountyInput {
  payersId: string;
  priceMethod: CountyPriceMethod;
  flat_rate_price?: number;
  starting_fare?: number;
  starting_mileage?: number;
  first_miles_price?: number;
  per_mile_price?: number;
  mileage_based_price?: IMileageBasedPrice[];
  passengerCopayInside: number;
  passengerCopayOutside: number;
  isActive?: boolean;
  file?: File;
}

/**
 * County create/update can carry a large geofence file. These requests have
 * no time limit (0 disables fetchBaseQuery's default 20s timeout): they must
 * run until the server finishes.
 */
const NO_TIMEOUT = 0;

export const countyPayerId = (county?: ICounty | null): string => {
  if (!county?.payersId) return "";
  return typeof county.payersId === "string" ? county.payersId : county.payersId._id || "";
};

const API_PRICE_METHODS: CountyPriceMethod[] = ["flat_rate", "per_mile", "mileage_based"];

export const toApiPriceMethod = (method?: string): CountyPriceMethod => {
  const value = String(method || "")
    .trim()
    .toLowerCase();
  if (value === "flat_rate" || value === "flat" || value === "geofence") return "flat_rate";
  if (value === "per_mile") return "per_mile";
  if (API_PRICE_METHODS.includes(value as CountyPriceMethod)) return value as CountyPriceMethod;
  return "mileage_based";
};

const buildCountyFormData = (input: ISaveCountyInput): FormData => {
  const formData = new FormData();
  const priceMethod = toApiPriceMethod(input.priceMethod);
  formData.append("payersId", input.payersId);
  formData.append("priceMethod", priceMethod);
  formData.append("passengerCopayInside", String(input.passengerCopayInside ?? 0));
  formData.append("passengerCopayOutside", String(input.passengerCopayOutside ?? 0));
  if (input.isActive !== undefined) {
    formData.append("isActive", String(input.isActive));
  }

  if (priceMethod === "flat_rate") {
    formData.append("flat_rate_price", String(input.flat_rate_price ?? 0));
  } else if (priceMethod === "per_mile") {
    formData.append("starting_fare", String(input.starting_fare ?? 0));
    formData.append("first_miles_price", String(input.first_miles_price ?? 0));
    formData.append("per_mile_price", String(input.per_mile_price ?? 0));
  } else {
    const rawTiers =
      Array.isArray(input.mileage_based_price) && input.mileage_based_price.length > 0
        ? input.mileage_based_price
        : [
            {
              starting_mileage: input.starting_mileage ?? 0,
              first_miles_price: input.first_miles_price ?? 0,
              per_mile_price: input.per_mile_price ?? 0,
            },
          ];

    const sanitizedTiers = rawTiers.map((t) => ({
      starting_mileage: Number(t.starting_mileage) || 0,
      first_miles_price: Number(t.first_miles_price) || 0,
      per_mile_price: Number(t.per_mile_price) || 0,
    }));

    formData.append("mileage_based_price", JSON.stringify(sanitizedTiers));
    formData.append("starting_mileage", String(sanitizedTiers[0]?.starting_mileage ?? 0));
    formData.append("first_miles_price", String(sanitizedTiers[0]?.first_miles_price ?? 0));
    formData.append("per_mile_price", String(sanitizedTiers[0]?.per_mile_price ?? 0));
  }

  if (input.file) formData.append("file", input.file);
  return formData;
};

export const unwrapCounty = (response: any): ICounty | undefined => {
  const raw = response?.data ?? response;
  if (Array.isArray(raw)) return raw[0];
  if (raw && typeof raw === "object" && (raw._id || raw.payersId)) return raw as ICounty;
  return undefined;
};

const mergeCountyCaches = (
  dispatch: (action: unknown) => void,
  payersId: string,
  saved: ICounty,
) => {
  const mergeCounty = (draft: ICountiesResponse) => {
    const idx = draft.data.findIndex((c) => c._id === saved._id || countyPayerId(c) === payersId);
    if (idx >= 0) draft.data[idx] = { ...draft.data[idx], ...saved };
    else draft.data.push(saved);
  };
  dispatch(coverageApi.util.updateQueryData("getCounties", undefined, mergeCounty));
};

export interface IPayersResponse {
  success: boolean;
  message?: string;
  data: IPayer[];
}

export interface IPayerMutationResponse {
  success: boolean;
  message?: string;
  data?: IPayer;
}

export interface IFacility {
  _id: string;
  name: string;
  type: FacilityType;
  status?: boolean;
  isDeleted?: boolean;
}

export interface IFacilityBody {
  name: string;
  type: FacilityType;
}

export interface IFacilitiesResponse {
  success: boolean;
  message?: string;
  data: IFacility[];
}

export interface IFacilityMutationResponse {
  success: boolean;
  message?: string;
  data?: IFacility;
}

const normalizeList = <T>(response: any): T[] =>
  Array.isArray(response) ? response : Array.isArray(response?.data) ? response.data : [];

export const coverageApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getPayers: builder.query<IPayersResponse, void>({
      query: () => ({ url: "/payers", method: "GET" }),
      transformResponse: (response: any): IPayersResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: normalizeList<IPayer>(response),
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Payers" as const, id: _id })),
              { type: "Payers", id: "LIST" },
            ]
          : [{ type: "Payers", id: "LIST" }],
    }),
    createPayer: builder.mutation<IPayerMutationResponse, IPayerBody>({
      query: (body) => ({
        url: "/payers",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Payers", id: "LIST" }],
    }),
    updatePayer: builder.mutation<IPayerMutationResponse, { id: string; body: IPayerBody }>({
      query: ({ id, body }) => ({
        url: `/payers/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Payers", id: arg.id },
        { type: "Payers", id: "LIST" },
      ],
    }),
    getCounties: builder.query<ICountiesResponse, void>({
      query: () => ({ url: "/counties", method: "GET" }),
      transformResponse: (response: any): ICountiesResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: normalizeList<ICounty>(response),
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Counties" as const, id: _id })),
              { type: "Counties", id: "LIST" },
            ]
          : [{ type: "Counties", id: "LIST" }],
    }),
    /** Booking / history pickers — name + payersId + allowed trip reasons only. */
    getCountyNames: builder.query<ICountyNamesResponse, void>({
      query: () => ({
        url: "/counties",
        method: "GET",
        // `v` busts RTK cache from older name-only responses that lacked tripReasons.
        params: { fields: "name,isActive,payersId,programRules,timezone", v: 4 },
      }),
      transformResponse: (response: any): ICountyNamesResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: normalizeList<ICounty>(response).map((county) => {
          const program: any = county.programRules || {};
          const rawReasons = program.tripReasons;
          const reasonRules: ICountyTripReasonRule[] | undefined = Array.isArray(rawReasons)
            ? rawReasons
                .map((r: any) => ({
                  name: String(r?.name || "").trim(),
                  inside: r?.inside === "blocked" ? ("blocked" as const) : ("allowed" as const),
                  outside: r?.outside === "blocked" ? ("blocked" as const) : ("allowed" as const),
                  maxMiles: typeof r?.maxMiles === "number" ? r.maxMiles : null,
                }))
                .filter((r) => r.name)
            : undefined;
          return {
            _id: county._id,
            name: county.name,
            isActive: county.isActive,
            payersId: countyPayerId(county) || undefined,
            tripReasonsLoaded: Array.isArray(rawReasons),
            timezone: county.timezone || undefined,
            tripReasons: reasonRules?.map((r) => r.name),
            tripReasonRules: reasonRules,
            extraStopsAllowed: program.extraStopsAllowed,
            companionsAllowed: program.companionsAllowed,
            maximumCompanions:
              typeof program.maximumCompanions === "number" ? program.maximumCompanions : null,
            minReturnGapMinutes:
              typeof program.minReturnGapMinutes === "number" ? program.minReturnGapMinutes : undefined,
          };
        }),
      }),
      providesTags: [
        { type: "Counties", id: "LIST" },
        { type: "Counties", id: "NAMES" },
      ],
    }),
    getCountyById: builder.query<{ success: boolean; message?: string; data?: ICounty }, string>({
      query: (id) => ({ url: `/counties/${id}`, method: "GET" }),
      transformResponse: (response: any) => {
        const raw = response?.data ?? response;
        const data =
          raw && typeof raw === "object" && (raw._id || raw.payersId)
            ? (raw as ICounty)
            : undefined;
        return {
          success: response?.success !== false,
          message: response?.message,
          data,
        };
      },
      providesTags: (_r, _e, id) => [{ type: "Counties", id }],
    }),
    /** Turns a county contract off (server sets isActive false). For
     *  contracts with no linked funding source record. */
    deleteCounty: builder.mutation<unknown, string>({
      query: (id) => ({ url: `/counties/${id}`, method: "DELETE" }),
      invalidatesTags: (_r, _e, id) => [
        { type: "Counties", id },
        { type: "Counties", id: "LIST" },
      ],
    }),
    saveCounty: builder.mutation<ICountyMutationResponse, ISaveCountyInput>({
      query: (input) => ({
        url: "/counties",
        method: "POST",
        body: buildCountyFormData(input),
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Counties", id: "LIST" },
        { type: "Counties", id: `PAYER_${arg.payersId}` },
      ],
      async onQueryStarted(input, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const saved = unwrapCounty(data);
          if (!saved) return;
          mergeCountyCaches(dispatch, input.payersId, saved);
        } catch {
          /* cache stays until invalidation refetch */
        }
      },
    }),
    /** Full Funding Source Contract create (pricingRules, geofences[], eligibility, …). */
    createCountyContract: builder.mutation<
      ICountyMutationResponse,
      { formData: FormData; payersId: string }
    >({
      query: ({ formData }) => ({
        url: "/counties",
        method: "POST",
        body: formData,
        timeout: NO_TIMEOUT,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Counties", id: "LIST" },
        { type: "Counties", id: `PAYER_${arg.payersId}` },
      ],
      async onQueryStarted({ payersId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const saved = unwrapCounty(data);
          if (!saved) return;
          mergeCountyCaches(dispatch, payersId, saved);
        } catch {
          /* cache stays until invalidation refetch */
        }
      },
    }),
    /** Full Funding Source Contract update. */
    updateCountyContract: builder.mutation<
      ICountyMutationResponse,
      { id: string; formData: FormData; payersId: string }
    >({
      query: ({ id, formData }) => ({
        url: `/counties/${id}`,
        method: "PATCH",
        body: formData,
        timeout: NO_TIMEOUT,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Counties", id: arg.id },
        { type: "Counties", id: "LIST" },
        { type: "Counties", id: `PAYER_${arg.payersId}` },
      ],
      async onQueryStarted({ payersId }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          const saved = unwrapCounty(data);
          if (!saved) return;
          mergeCountyCaches(dispatch, payersId, saved);
        } catch {
          /* cache stays until invalidation refetch */
        }
      },
    }),
    updateCounty: builder.mutation<ICountyMutationResponse, { id: string; body: ISaveCountyInput }>(
      {
        query: ({ id, body }) => ({
          url: `/counties/${id}`,
          method: "PATCH",
          body: buildCountyFormData(body),
        }),
        invalidatesTags: (_r, _e, arg) => [
          { type: "Counties", id: arg.id },
          { type: "Counties", id: "LIST" },
          { type: "Counties", id: `PAYER_${arg.body.payersId}` },
        ],
        async onQueryStarted({ body }, { dispatch, queryFulfilled }) {
          try {
            const { data } = await queryFulfilled;
            const saved = unwrapCounty(data);
            if (!saved) return;
            mergeCountyCaches(dispatch, body.payersId, saved);
          } catch {
            /* cache stays until invalidation refetch */
          }
        },
      },
    ),
    getFacilities: builder.query<IFacilitiesResponse, void>({
      query: () => ({ url: "/facilities-and-programs", method: "GET" }),
      transformResponse: (response: any): IFacilitiesResponse => ({
        success: response?.success !== false,
        message: response?.message,
        data: normalizeList<IFacility>(response),
      }),
      providesTags: (result) =>
        result?.data
          ? [
              ...result.data.map(({ _id }) => ({ type: "Facilities" as const, id: _id })),
              { type: "Facilities", id: "LIST" },
            ]
          : [{ type: "Facilities", id: "LIST" }],
    }),
    createFacility: builder.mutation<IFacilityMutationResponse, IFacilityBody>({
      query: (body) => ({
        url: "/facilities-and-programs",
        method: "POST",
        body,
      }),
      invalidatesTags: [{ type: "Facilities", id: "LIST" }],
    }),
    updateFacility: builder.mutation<
      IFacilityMutationResponse,
      { id: string; body: IFacilityBody }
    >({
      query: ({ id, body }) => ({
        url: `/facilities-and-programs/${id}`,
        method: "PATCH",
        body,
      }),
      invalidatesTags: (_r, _e, arg) => [
        { type: "Facilities", id: arg.id },
        { type: "Facilities", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const {
  useGetPayersQuery,
  useCreatePayerMutation,
  useUpdatePayerMutation,
  useGetCountiesQuery,
  useGetCountyNamesQuery,
  useGetCountyByIdQuery,
  useSaveCountyMutation,
  useDeleteCountyMutation,
  useCreateCountyContractMutation,
  useUpdateCountyContractMutation,
  useUpdateCountyMutation,
  useGetFacilitiesQuery,
  useCreateFacilityMutation,
  useUpdateFacilityMutation,
} = coverageApi;
