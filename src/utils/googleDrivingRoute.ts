import { env, getAuthToken } from "@/config/env";
import { serverDrivingRoute, type ServerRouteOption } from "@/utils/serverMaps";

export type LatLngPoint = { lat: number; lng: number };

export type DrivingRouteDetails = {
  path: LatLngPoint[];
  distanceMeters: number | null;
  durationSeconds: number | null;
  staticDurationSeconds: number | null;
  trafficAware: boolean;
  source: "google" | "server" | "osrm" | "fallback";
};

type GoogleMapsNs = {
  maps: {
    importLibrary?: (name: string) => Promise<{
      Route?: {
        computeRoutes: (req: Record<string, unknown>) => Promise<{
          routes?: Array<{
            path?: unknown[];
            legs?: Array<{ path?: unknown[] }>;
            distanceMeters?: number;
            durationMillis?: number;
            staticDurationMillis?: number;
            createPolylines?: (
              opts?: Record<string, unknown>,
            ) => Array<{ setMap: (map: unknown | null) => void }>;
          }>;
        }>;
      };
    }>;
    Polyline: new (opts: Record<string, unknown>) => { setMap: (map: unknown | null) => void };
    SymbolPath: { FORWARD_CLOSED_ARROW: unknown };
  };
};

const routeDetailsCache = new Map<string, DrivingRouteDetails>();
const routeDetailsRequests = new Map<string, Promise<DrivingRouteDetails>>();
let googleRoutesBlocked = false;

function cacheKey(points: LatLngPoint[]): string {
  return points.map((p) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`).join("|");
}

function toLatLngPoint(value: unknown): LatLngPoint | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const nested =
    v.location && typeof v.location === "object" ? (v.location as Record<string, unknown>) : v;
  const latRaw =
    typeof nested.lat === "function"
      ? (nested.lat as () => number)()
      : (nested.lat ?? nested.latitude);
  const lngRaw =
    typeof nested.lng === "function"
      ? (nested.lng as () => number)()
      : (nested.lng ?? nested.longitude);
  const lat = Number(latRaw);
  const lng = Number(lngRaw);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  return { lat, lng };
}

function pointsFromUnknown(list: unknown): LatLngPoint[] {
  if (!Array.isArray(list)) return [];
  return list.map(toLatLngPoint).filter((p): p is LatLngPoint => Boolean(p));
}

function formatRoutesError(err: unknown): string {
  if (!err) return "Unknown Routes error";
  if (typeof err === "string") return err;
  const e = err as Record<string, unknown>;
  const status = e.status || e.code;
  const message = e.message || e.statusText;
  return [status, message].filter(Boolean).join(": ") || String(err);
}

function isRoutesPermissionDenied(err: unknown): boolean {
  const text = formatRoutesError(err).toUpperCase();
  return (
    text.includes("PERMISSION_DENIED") ||
    text.includes("REQUEST_DENIED") ||
    text.includes("API_KEY_SERVICE_BLOCKED")
  );
}

async function computeRouteViaMapsJs(
  google: GoogleMapsNs,
  origin: LatLngPoint,
  destination: LatLngPoint,
  intermediates: LatLngPoint[],
): Promise<DrivingRouteDetails | null> {
  const importLibrary = google.maps.importLibrary;
  if (typeof importLibrary !== "function") return null;

  const lib = await importLibrary("routes");
  const Route = lib?.Route;
  if (!Route?.computeRoutes) return null;

  const request: Record<string, unknown> = {
    origin,
    destination,
    travelMode: "DRIVING",
    routingPreference: "TRAFFIC_AWARE",
    fields: ["path", "legs", "distanceMeters", "durationMillis", "staticDurationMillis"],
  };
  if (intermediates.length) {
    request.intermediates = intermediates.map((location) => ({ location }));
  }

  const { routes } = await Route.computeRoutes(request);
  const route = routes?.[0];
  if (!route) return null;

  const fromPath = pointsFromUnknown(route.path);
  const fromLegs = (route.legs || []).flatMap((leg) => pointsFromUnknown(leg.path));
  const path = fromPath.length > 1 ? fromPath : fromLegs;
  if (path.length < 2) return null;

  const durationMillis = Number(route.durationMillis);
  const staticDurationMillis = Number(route.staticDurationMillis);
  const distanceMeters = Number(route.distanceMeters);
  return {
    path,
    distanceMeters: Number.isFinite(distanceMeters) ? distanceMeters : null,
    durationSeconds: Number.isFinite(durationMillis) ? durationMillis / 1000 : null,
    staticDurationSeconds: Number.isFinite(staticDurationMillis)
      ? staticDurationMillis / 1000
      : null,
    trafficAware: Number.isFinite(durationMillis) && Number.isFinite(staticDurationMillis),
    source: "google",
  };
}

/**
 * Road line from our server (its Google key has the Routes API). Used when the
 * browser key does not allow Routes; before, the map then fell to the free
 * OSRM server and, when that was busy, to a straight line.
 */
async function routeLineViaServer(points: LatLngPoint[]): Promise<LatLngPoint[] | null> {
  const token = getAuthToken();
  if (!token || points.length < 2 || points.length > 5) return null;
  const clean = token.startsWith("Bearer ") ? token.slice(7) : token;
  const response = await fetch(`${env.apiBaseUrl}/booking/route-line`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${clean}` },
    body: JSON.stringify({ points: points.map((p) => [p.lng, p.lat]) }),
  });
  if (!response.ok) return null;
  const body = await response.json();
  const line = body?.data;
  if (!Array.isArray(line) || line.length < 2) return null;
  const path = line
    .map((pair: unknown) => {
      const [lng, lat] = pair as [number, number];
      return { lat: Number(lat), lng: Number(lng) };
    })
    .filter((p: LatLngPoint) => Number.isFinite(p.lat) && Number.isFinite(p.lng));
  return path.length >= 2 ? path : null;
}

/** Length of a path in metres. */
function pathMeters(path: LatLngPoint[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) total += metersBetween(path[i - 1], path[i]);
  return total;
}

async function computeRouteViaOsrm(points: LatLngPoint[]): Promise<DrivingRouteDetails | null> {
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson`,
  );
  if (!response.ok) return null;
  const data = await response.json();
  const route = data?.routes?.[0];
  const line = route?.geometry?.coordinates;
  if (!Array.isArray(line) || line.length < 2) return null;
  const path = line.map((pair: unknown) => {
    const [lng, lat] = pair as [number, number];
    return { lat, lng };
  });
  return {
    path,
    distanceMeters: Number.isFinite(Number(route.distance)) ? Number(route.distance) : null,
    durationSeconds: Number.isFinite(Number(route.duration)) ? Number(route.duration) : null,
    staticDurationSeconds: null,
    trafficAware: false,
    source: "osrm",
  };
}

const toLngLat = (p: LatLngPoint): [number, number] => [p.lng, p.lat];

const serverOptionPath = (option: ServerRouteOption): LatLngPoint[] =>
  option.path
    .map(([lng, lat]) => ({ lat: Number(lat), lng: Number(lng) }))
    .filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lng));

async function computeDrivingRouteDetails(
  google: GoogleMapsNs,
  waypointPoints: LatLngPoint[],
): Promise<DrivingRouteDetails> {
  const origin = waypointPoints[0];
  const destination = waypointPoints[waypointPoints.length - 1];
  const intermediates = waypointPoints.slice(1, -1);

  // 1) Google Routes (live traffic) through our server, with the backend key:
  // works whatever APIs the browser key allows.
  const fromServer = await serverDrivingRoute(waypointPoints.map(toLngLat));
  if (fromServer?.value) {
    const route = fromServer.value;
    const path = serverOptionPath(route);
    if (path.length >= 2) {
      return {
        path,
        distanceMeters: route.distanceMeters ?? pathMeters(path),
        durationSeconds: route.durationSeconds,
        staticDurationSeconds: route.staticDurationSeconds,
        trafficAware: route.trafficAware,
        source: "google",
      };
    }
  }

  // 2) Fallbacks: browser Routes (browser key), server road line, OSRM.
  if (!googleRoutesBlocked) {
    try {
      const mapsRoute = await computeRouteViaMapsJs(google, origin, destination, intermediates);
      if (mapsRoute) return mapsRoute;
    } catch (err) {
      if (isRoutesPermissionDenied(err)) googleRoutesBlocked = true;
      console.warn("[Maps] Google route (browser key) failed", formatRoutesError(err));
    }
  }

  try {
    const serverPath = await routeLineViaServer(waypointPoints);
    if (serverPath) {
      return {
        path: serverPath,
        distanceMeters: pathMeters(serverPath),
        durationSeconds: null,
        staticDurationSeconds: null,
        trafficAware: false,
        source: "server",
      };
    }
  } catch (err) {
    console.warn("[Maps] Server route line failed", err);
  }

  try {
    const osrmRoute = await computeRouteViaOsrm(waypointPoints);
    if (osrmRoute) return osrmRoute;
  } catch (err) {
    console.warn("[Maps] Road-following fallback failed", err);
  }

  return {
    path: waypointPoints,
    distanceMeters: null,
    durationSeconds: null,
    staticDurationSeconds: null,
    trafficAware: false,
    source: "fallback",
  };
}

export async function getDrivingRouteDetails(
  google: GoogleMapsNs,
  waypointPoints: LatLngPoint[],
): Promise<DrivingRouteDetails> {
  if (waypointPoints.length < 2) {
    return {
      path: waypointPoints,
      distanceMeters: null,
      durationSeconds: null,
      staticDurationSeconds: null,
      trafficAware: false,
      source: "fallback",
    };
  }

  const key = cacheKey(waypointPoints);
  const cached = routeDetailsCache.get(key);
  if (cached) return cached;

  const pending = routeDetailsRequests.get(key);
  if (pending) return pending;

  const request = computeDrivingRouteDetails(google, waypointPoints).then((details) => {
    routeDetailsCache.set(key, details);
    routeDetailsRequests.delete(key);
    return details;
  });
  routeDetailsRequests.set(key, request);
  return request;
}

/**
 * Prefer Maps JS `Route.computeRoutes()` → `route.path`.
 * If the dashboard key still blocks Routes API, use a road-following fallback
 * so the map always has a line, then last-resort the waypoint path.
 */
export async function getDrivingRoutePath(
  google: GoogleMapsNs,
  waypointPoints: LatLngPoint[],
): Promise<LatLngPoint[]> {
  return (await getDrivingRouteDetails(google, waypointPoints)).path;
}

/** Straight-line distance in metres (haversine). */
export function metersBetween(a: LatLngPoint, b: LatLngPoint): number {
  const R = 6_371_000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function createDirectionalRoutePolyline(
  google: GoogleMapsNs,
  map: unknown,
  path: LatLngPoint[],
  strokeColor = "#2969CD",
): InstanceType<GoogleMapsNs["maps"]["Polyline"]> | null {
  if (path.length < 2) return null;
  return new google.maps.Polyline({
    path,
    geodesic: false,
    strokeColor,
    strokeOpacity: 0.95,
    strokeWeight: 5,
    map,
  });
}

/** One driving route the dispatcher can pick on the booking map. */
export type DrivingRouteOption = {
  path: LatLngPoint[];
  distanceMeters: number;
  durationSeconds: number | null;
  description: string;
  source: "google" | "server" | "osrm";
};

const METERS_PER_MILE = 1609.344;

export const metersToMiles = (meters: number): number => meters / METERS_PER_MILE;

const alternativesCache = new Map<string, DrivingRouteOption[]>();

/** Shortest first; duration breaks a tie. */
const byDistance = (a: DrivingRouteOption, b: DrivingRouteOption) =>
  a.distanceMeters - b.distanceMeters ||
  (a.durationSeconds ?? Infinity) - (b.durationSeconds ?? Infinity);

async function alternativesViaMapsJs(
  google: GoogleMapsNs,
  points: LatLngPoint[],
): Promise<DrivingRouteOption[]> {
  const importLibrary = google.maps.importLibrary;
  if (typeof importLibrary !== "function") return [];
  const lib = await importLibrary("routes");
  const Route = lib?.Route;
  if (!Route?.computeRoutes) return [];

  const intermediates = points.slice(1, -1);
  const request: Record<string, unknown> = {
    origin: points[0],
    destination: points[points.length - 1],
    travelMode: "DRIVING",
    // Google returns alternatives only for trips without a stop.
    computeAlternativeRoutes: intermediates.length === 0,
    fields: ["path", "legs", "distanceMeters", "durationMillis", "description"],
  };
  if (intermediates.length) {
    request.intermediates = intermediates.map((location) => ({ location }));
  }

  const { routes } = await Route.computeRoutes(request);
  return (routes || [])
    .map((route, index): DrivingRouteOption | null => {
      const fromPath = pointsFromUnknown(route.path);
      const fromLegs = (route.legs || []).flatMap((leg) => pointsFromUnknown(leg.path));
      const path = fromPath.length > 1 ? fromPath : fromLegs;
      const distanceMeters = Number(route.distanceMeters);
      if (path.length < 2 || !Number.isFinite(distanceMeters) || distanceMeters <= 0) {
        return null;
      }
      const durationMillis = Number(route.durationMillis);
      const description = (route as { description?: unknown }).description;
      return {
        path,
        distanceMeters,
        durationSeconds: Number.isFinite(durationMillis) ? durationMillis / 1000 : null,
        description:
          typeof description === "string" && description.trim()
            ? description.trim()
            : `Route ${index + 1}`,
        source: "google",
      };
    })
    .filter((r): r is DrivingRouteOption => Boolean(r));
}

async function alternativesViaOsrm(points: LatLngPoint[]): Promise<DrivingRouteOption[]> {
  const coords = points.map((p) => `${p.lng},${p.lat}`).join(";");
  const alternatives = points.length === 2 ? "&alternatives=3" : "";
  const response = await fetch(
    `https://router.project-osrm.org/route/v1/driving/${coords}?overview=full&geometries=geojson${alternatives}`,
  );
  if (!response.ok) return [];
  const data = await response.json();
  const routes: any[] = Array.isArray(data?.routes) ? data.routes : [];
  return routes
    .map((route, index): DrivingRouteOption | null => {
      const line = route?.geometry?.coordinates;
      const distanceMeters = Number(route?.distance);
      if (!Array.isArray(line) || line.length < 2 || !(distanceMeters > 0)) return null;
      const duration = Number(route?.duration);
      return {
        path: line.map(([lng, lat]: [number, number]) => ({ lat, lng })),
        distanceMeters,
        durationSeconds: Number.isFinite(duration) ? duration : null,
        description: `Route ${index + 1}`,
        source: "osrm",
      };
    })
    .filter((r): r is DrivingRouteOption => Boolean(r));
}

/**
 * Driving routes through `points` (pickup, optional stop, drop-off), shortest
 * first. Google Routes first; OSRM if the key blocks Routes. Empty when no
 * road route could be found.
 */
export async function getDrivingRouteAlternatives(
  google: GoogleMapsNs,
  points: LatLngPoint[],
): Promise<DrivingRouteOption[]> {
  if (points.length < 2) return [];
  const key = cacheKey(points);
  const cached = alternativesCache.get(key);
  if (cached) return cached;

  let options: DrivingRouteOption[] = [];
  // Google Routes through our server first (backend key).
  const fromServer = await serverDrivingRoute(points.map(toLngLat), { alternatives: true });
  if (fromServer?.value) {
    const route = fromServer.value;
    options = [route, ...(route.alternatives || [])]
      .map((option, index): DrivingRouteOption | null => {
        const path = serverOptionPath(option);
        const distanceMeters = option.distanceMeters ?? (path.length > 1 ? pathMeters(path) : 0);
        if (path.length < 2 || !(distanceMeters > 0)) return null;
        return {
          path,
          distanceMeters,
          durationSeconds: option.durationSeconds,
          description: option.description || `Route ${index + 1}`,
          source: "google",
        };
      })
      .filter((r): r is DrivingRouteOption => Boolean(r));
  }
  if (!options.length && !googleRoutesBlocked) {
    try {
      options = await alternativesViaMapsJs(google, points);
    } catch (err) {
      if (isRoutesPermissionDenied(err)) googleRoutesBlocked = true;
      console.warn("[Maps] Route alternatives failed", formatRoutesError(err));
    }
  }
  if (!options.length) {
    try {
      const serverPath = await routeLineViaServer(points);
      if (serverPath) {
        options = [
          {
            path: serverPath,
            distanceMeters: pathMeters(serverPath),
            durationSeconds: null,
            description: "Route 1",
            source: "server",
          },
        ];
      }
    } catch (err) {
      console.warn("[Maps] Server route line failed", err);
    }
  }
  if (!options.length) {
    try {
      options = await alternativesViaOsrm(points);
    } catch (err) {
      console.warn("[Maps] OSRM route alternatives failed", err);
    }
  }

  const sorted = [...options].sort(byDistance);
  if (sorted.length) alternativesCache.set(key, sorted);
  return sorted;
}
