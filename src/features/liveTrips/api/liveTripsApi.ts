import { baseApi } from "@/redux/baseApi";
import type { IBooking } from "@/redux/api/bookingApi";

/**
 * QA round 5 #1: Live Trips loaded GET /booking, which is the Pending Review
 * queue, so it never had an assigned or en-route trip ("0 active trips").
 * GET /booking/live returns every trip with a driver that is not finished.
 *
 * Tags: the admin socket invalidates "bookings" and ActiveTrips on trip
 * events (assign, cancel, no-show, …). Driver steps (en route, arrived, picked
 * up, dropped off) send no staff event, so the page also polls.
 */
export const LIVE_TRIPS_POLL_MS = 15_000;

export const liveTripsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLiveTrips: builder.query<IBooking[], void>({
      query: () => ({ url: "/booking/live", method: "GET" }),
      transformResponse: (response: { data?: unknown } | unknown[]) => {
        const list = Array.isArray(response)
          ? response
          : Array.isArray((response as { data?: unknown })?.data)
            ? ((response as { data: unknown[] }).data)
            : [];
        return list as IBooking[];
      },
      providesTags: [
        { type: "bookings", id: "LIST" },
        { type: "ActiveTrips", id: "LIST" },
      ],
    }),
  }),
  overrideExisting: false,
});

export const { useGetLiveTripsQuery } = liveTripsApi;
