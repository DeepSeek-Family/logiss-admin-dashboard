import { baseApi } from "../baseApi";

export type TripActivityType =
  | "on_the_way_to_pickup"
  | "driver_arrived"
  | "passenger_onboard"
  | "passenger_dropped_off";

export interface TripActivity {
  _id: string;
  bookingId: string;
  tripNo: string;
  type: TripActivityType;
  bookingStatus: string;
  riderId?: string;
  riderName?: string;
  driverId?: string;
  driverName?: string;
  serviceDate?: string;
  pickupTime?: string;
  actorRole?: string;
  occurredAt: string;
  createdAt: string;
}

export interface TripActivitiesQueryParams {
  page?: number;
  limit?: number;
  type?: TripActivityType | "";
  searchTerm?: string;
  bookingId?: string;
  from?: string;
  to?: string;
}

export interface TripActivitiesResponse {
  pagination: { total: number; limit: number; page: number; totalPage: number };
  data: TripActivity[];
}

const normalize = (response: unknown): TripActivitiesResponse => {
  const body = (response || {}) as Partial<TripActivitiesResponse>;
  const p = body.pagination;
  return {
    pagination: {
      total: Number(p?.total) || 0,
      limit: Number(p?.limit) || 20,
      page: Number(p?.page) || 1,
      totalPage: Math.max(1, Number(p?.totalPage) || 1),
    },
    data: Array.isArray(body.data)
      ? body.data.filter((a): a is TripActivity => Boolean(a && a._id))
      : [],
  };
};

export const tripActivityApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getTripActivities: builder.query<TripActivitiesResponse, TripActivitiesQueryParams>({
      query: (args) => {
        const params: Record<string, string | number> = {};
        Object.entries(args).forEach(([key, value]) => {
          if (value !== undefined && value !== null && value !== "") params[key] = value;
        });
        return { url: "/trip-activities", method: "GET", params };
      },
      transformResponse: normalize,
    }),
  }),
  overrideExisting: false,
});

export const { useGetTripActivitiesQuery } = tripActivityApi;
