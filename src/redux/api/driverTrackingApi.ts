import { baseApi } from "../baseApi";

/** One GPS sample (roughly one per minute; stationary minutes may be thinned). */
export interface IDriverTrackPoint {
  t: string;
  lat: number;
  lng: number;
  speedMph: number | null;
}

export interface IDriverTrackSummary {
  pointCount: number;
  distanceMiles: number;
  maxSpeedMph: number;
  avgMovingSpeedMph: number;
  firstAt: string | null;
  lastAt: string | null;
}

export interface IDriverTrack {
  driverId: string;
  from: string;
  to: string;
  points: IDriverTrackPoint[];
  summary: IDriverTrackSummary;
}

export interface IDriverTrackQueryParams {
  driverId: string;
  /** ISO datetime; window must be under 24h and `from < to`. */
  from: string;
  to: string;
}

const toNumber = (value: unknown): number | null => {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const normalizeDriverTrack = (response: any, arg: IDriverTrackQueryParams): IDriverTrack => {
  const data = response?.data && !Array.isArray(response.data) ? response.data : response || {};
  const points: IDriverTrackPoint[] = (Array.isArray(data.points) ? data.points : [])
    .map((p: any) => ({
      t: String(p?.t ?? ""),
      lat: Number(p?.lat),
      lng: Number(p?.lng),
      speedMph: toNumber(p?.speedMph),
    }))
    .filter(
      (p: IDriverTrackPoint) =>
        p.t &&
        Number.isFinite(p.lat) &&
        Number.isFinite(p.lng) &&
        Math.abs(p.lat) <= 90 &&
        Math.abs(p.lng) <= 180,
    );
  const summary = data.summary || {};
  return {
    driverId: String(data.driverId ?? arg.driverId),
    from: String(data.from ?? arg.from),
    to: String(data.to ?? arg.to),
    points,
    summary: {
      pointCount: toNumber(summary.pointCount) ?? points.length,
      distanceMiles: toNumber(summary.distanceMiles) ?? 0,
      maxSpeedMph: toNumber(summary.maxSpeedMph) ?? 0,
      avgMovingSpeedMph: toNumber(summary.avgMovingSpeedMph) ?? 0,
      firstAt: summary.firstAt ?? points[0]?.t ?? null,
      lastAt: summary.lastAt ?? points[points.length - 1]?.t ?? null,
    },
  };
};

/** QA-15: dispatch map positions (server: GET /driver-tracking/live). */
export interface ILiveDriver {
  driverId: string;
  name: string;
  onDuty: boolean;
  /** null: no position received yet. live=false: last known, `at` says when. */
  location: { lat: number; lng: number; at: string; ageSeconds: number; live: boolean } | null;
  trip: {
    bookingId: string;
    status: string;
    pickupAddress: string | null;
    dropOffAddress: string | null;
    pickupLocation: number[] | null;
    dropOffLocation: number[] | null;
  } | null;
}

export const driverTrackingApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    getLiveDrivers: builder.query<{ drivers: ILiveDriver[]; generatedAt: string }, void>({
      query: () => ({ url: "/driver-tracking/live" }),
      transformResponse: (response: { data?: { drivers?: ILiveDriver[]; generatedAt?: string } }) => ({
        drivers: response?.data?.drivers ?? [],
        generatedAt: response?.data?.generatedAt ?? "",
      }),
    }),
    getDriverTrack: builder.query<IDriverTrack, IDriverTrackQueryParams>({
      query: ({ driverId, from, to }) => ({
        url: `/driver-tracking/${encodeURIComponent(driverId)}/track`,
        method: "GET",
        params: { from, to },
      }),
      transformResponse: (response: unknown, _meta, arg) => normalizeDriverTrack(response, arg),
      providesTags: (_result, _error, arg) => [{ type: "Drivers", id: `TRACK-${arg.driverId}` }],
    }),
  }),
  overrideExisting: false,
});

export const { useGetDriverTrackQuery, useGetLiveDriversQuery } = driverTrackingApi;
