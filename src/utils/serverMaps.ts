import { env, getAuthToken } from "@/config/env";

/**
 * Google Places (New), reverse geocoding and Routes through our server
 * (GET /maps/*), which calls Google with the backend key. The browser key then
 * only needs the Maps JavaScript API (map tiles, markers, lines); the direct
 * browser calls stay as a fallback when the server is unreachable.
 *
 * Every helper returns null when the server call fails (not signed in,
 * network, 4xx/5xx, rate limit), so callers can fall back.
 */

/** Points are sent as [longitude, latitude], like stored booking points. */
export type LngLatPair = [number, number];

const serverGet = async <T>(path: string, signal?: AbortSignal): Promise<T | null> => {
  const token = getAuthToken();
  if (!token) return null;
  const clean = token.startsWith("Bearer ") ? token.slice(7) : token;
  try {
    const response = await fetch(`${env.apiBaseUrl}${path}`, {
      method: "GET",
      headers: { Authorization: `Bearer ${clean}` },
      signal,
    });
    if (!response.ok) return null;
    const body = await response.json();
    return (body?.data ?? null) as T | null;
  } catch {
    return null;
  }
};

/** Wraps "no data" (a valid answer) so it can be told apart from a failure. */
export interface ServerResult<T> {
  value: T;
}

// ---- Places (New) ---------------------------------------------------------

export interface ServerPlaceSuggestion {
  placeId: string;
  main: string;
  secondary: string;
  text: string;
}

export const serverAutocomplete = async (
  input: string,
  sessionToken: string,
  signal?: AbortSignal,
): Promise<ServerPlaceSuggestion[] | null> => {
  const query = new URLSearchParams({ input, sessionToken });
  const data = await serverGet<{ suggestions?: ServerPlaceSuggestion[] }>(
    `/maps/places/autocomplete?${query.toString()}`,
    signal,
  );
  return data && Array.isArray(data.suggestions) ? data.suggestions : null;
};

export interface ServerPlaceDetails {
  placeId: string;
  formattedAddress: string | null;
  displayName: string | null;
  lat: number | null;
  lng: number | null;
}

export const serverPlaceDetails = async (
  placeId: string,
  sessionToken: string,
): Promise<ServerPlaceDetails | null> => {
  const query = new URLSearchParams({ sessionToken });
  return serverGet<ServerPlaceDetails>(
    `/maps/places/${encodeURIComponent(placeId)}?${query.toString()}`,
  );
};

/** Session token for one typing session + one details call (Google bills it as one). */
export const newPlacesSessionToken = (): string => {
  const c = typeof crypto !== "undefined" ? (crypto as Crypto) : null;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
};

// ---- Reverse geocoding ----------------------------------------------------

/**
 * Street address at a point (Google Geocoding on the server, plus codes
 * removed). `{ value: null }` = Google has no address there; null = the
 * server call failed.
 */
export const serverReverseGeocode = async (
  lat: number,
  lng: number,
): Promise<ServerResult<string | null> | null> => {
  const query = new URLSearchParams({ lat: String(lat), lng: String(lng) });
  const data = await serverGet<{ address?: string | null }>(
    `/maps/reverse-geocode?${query.toString()}`,
  );
  return data ? { value: data.address ?? null } : null;
};

// ---- Routes ---------------------------------------------------------------

export interface ServerRouteOption {
  path: LngLatPair[];
  distanceMeters: number | null;
  durationSeconds: number | null;
  staticDurationSeconds: number | null;
  description: string | null;
}

export interface ServerRoute extends ServerRouteOption {
  trafficAware: boolean;
  alternatives: ServerRouteOption[];
}

/**
 * Driving route (Google Routes with live traffic) through 2-10 points.
 * `{ value: null }` = no road route; null = the server call failed.
 */
export const serverDrivingRoute = async (
  points: LngLatPair[],
  { alternatives = false }: { alternatives?: boolean } = {},
): Promise<ServerResult<ServerRoute | null> | null> => {
  if (points.length < 2 || points.length > 10) return null;
  const query = new URLSearchParams({
    points: points.map(([lng, lat]) => `${lng.toFixed(6)},${lat.toFixed(6)}`).join("|"),
  });
  if (alternatives) query.set("alternatives", "1");
  const token = getAuthToken();
  if (!token) return null;
  const clean = token.startsWith("Bearer ") ? token.slice(7) : token;
  try {
    const response = await fetch(`${env.apiBaseUrl}/maps/route?${query.toString()}`, {
      headers: { Authorization: `Bearer ${clean}` },
    });
    if (!response.ok) return null;
    const body = await response.json();
    const data = body?.data as ServerRoute | null | undefined;
    if (!data) return { value: null };
    if (!Array.isArray(data.path) || data.path.length < 2) return { value: null };
    return { value: data };
  } catch {
    return null;
  }
};
