import {
  newPlacesSessionToken,
  serverAutocomplete,
  serverPlaceDetails,
} from "@/utils/serverMaps";
import { sameStreetAddress, suggestionForAddress, type FormPair } from "./addressChoice";

const cache = new Map<string, FormPair | null>();
const cacheKey = (address: string) => address.trim().toLowerCase().replace(/\s+/g, " ");

/**
 * Where a recent address's text is, from the same Google address search the
 * address fields use (through our server): [lat, lng], or null when the text
 * is not found, could be several places, or the server can't be reached.
 * One search per address per page load (answers are cached; failures are not).
 */
export const lookupAddressPoint = async (address: string): Promise<FormPair | null> => {
  const key = cacheKey(address);
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;
  const session = newPlacesSessionToken();
  const suggestions = await serverAutocomplete(address.trim(), session);
  if (!suggestions) return null;
  const hit = suggestionForAddress(
    address,
    suggestions.map((s) => ({ ...s, text: s.text || [s.main, s.secondary].filter(Boolean).join(", ") })),
  );
  if (!hit) {
    cache.set(key, null);
    return null;
  }
  const details = await serverPlaceDetails(hit.placeId, session);
  if (!details) return null;
  const lat = Number(details.lat);
  const lng = Number(details.lng);
  const usable =
    details.lat != null &&
    details.lng != null &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180 &&
    (!details.formattedAddress || sameStreetAddress(address, details.formattedAddress));
  const point: FormPair | null = usable ? [lat, lng] : null;
  cache.set(key, point);
  return point;
};

/** Tests only. */
export const clearAddressPointCache = () => cache.clear();
