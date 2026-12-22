import type { IRecentAddress } from "@/redux/api/bookingApi";

/** Server points are [lng, lat]; the booking form keeps [lat, lng]. */
export const recentToFormCoords = (location: unknown): [number, number] | null => {
  if (!Array.isArray(location) || location.length !== 2) return null;
  const [lng, lat] = location as unknown[];
  if (typeof lng !== "number" || typeof lat !== "number") return null;
  if (!Number.isFinite(lng) || !Number.isFinite(lat)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return [lat, lng];
};

/** Usable rows only, newest first as sent, without the one already typed. */
export const recentChoices = (rows: IRecentAddress[] | undefined, current: string) => {
  const typed = current.trim().toLowerCase();
  return (rows ?? []).filter(
    (row) =>
      typeof row?.address === "string" &&
      row.address.trim() &&
      recentToFormCoords(row.location) &&
      row.address.trim().toLowerCase() !== typed,
  );
};

/** Only a bare "37.42, -77.59" pair (not "9 Oak Rd, Apt 4"). */
export const isCoordinateText = (value: string) =>
  /^\s*\(?\s*-?\d{1,3}(?:\.\d+)?\s*[,\s]\s*-?\d{1,3}(?:\.\d+)?\s*\)?\s*$/.test(value);

/**
 * Address text sent with the booking (for the passenger's recent list).
 * A typed "lat,lng" pair is not an address, so it is not sent.
 */
export const addressTextForBooking = (text: string): string | undefined => {
  const value = text.replace(/\s+/g, " ").trim();
  if (!value || isCoordinateText(value)) return undefined;
  return value.slice(0, 300);
};

/**
 * Address shown in a booking-form pin's hover text ("Pickup: 9901 Lori Rd, …").
 * Empty text and a typed "lat,lng" pair are not an address: the pin then says
 * only "Pickup" / "Drop-off".
 */
export const pinAddress = (text?: string | null): string | undefined => {
  const value = (text ?? "").replace(/\s+/g, " ").trim();
  return value && !isCoordinateText(value) ? value : undefined;
};
