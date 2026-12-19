import { useEffect, useMemo, useState } from "react";
import { parseLatLng } from "@/features/bookings/utils/helpers";
import { isPlusCode, labelledCoordinates, reverseGeocodeLngLat } from "@/utils/geofenceEngine";
import { loadGoogleMapsScript } from "@/shared/components/ui/GoogleAddressInput";
import { normalizeAddressText } from "@/utils/addressText";

const COORDS_PATTERN = /^-?\d{1,3}\.\d+\s*,\s*-?\d{1,3}\./;

export const looksLikeCoordinateLabel = (text?: string | null): boolean => {
  const s = String(text || "").trim();
  if (!s) return false;
  return COORDS_PATTERN.test(s) || /^-?\d{1,3}\.\d+$/.test(s);
};

interface RouteLocationLabelProps {
  locationRaw?: unknown;
  displayFallback?: string;
  className?: string;
  /** Full address on several lines (detail panels) instead of one cut line. */
  wrap?: boolean;
}

export const RouteLocationLabel = ({
  locationRaw,
  displayFallback = "",
  className = "",
  wrap = false,
}: RouteLocationLabelProps) => {
  const parsed = useMemo(() => parseLatLng(locationRaw), [locationRaw]);
  const fallback = normalizeAddressText(displayFallback);
  /** Stored street address text: shown as is, no lookup. */
  const addressText = fallback && !looksLikeCoordinateLabel(fallback) && !isPlusCode(fallback) ? fallback : "";

  const [text, setText] = useState(() => {
    if (addressText) return addressText;
    if (parsed) return "Loading…";
    return fallback || "—";
  });

  useEffect(() => {
    if (addressText) {
      setText(addressText);
      return;
    }
    if (!parsed) {
      setText(fallback || "—");
      return;
    }

    let cancelled = false;
    setText("Loading…");

    void (async () => {
      if (import.meta.env.VITE_GOOGLE_MAPS) {
        try {
          await loadGoogleMapsScript();
        } catch {
          /* Nominatim still runs */
        }
      }
      const addr = await reverseGeocodeLngLat(parsed.lng, parsed.lat);
      if (cancelled) return;
      // No street address anywhere: coordinates, labelled as such.
      setText(normalizeAddressText(addr) || labelledCoordinates(parsed.lat, parsed.lng));
    })();

    return () => {
      cancelled = true;
    };
  }, [parsed?.lat, parsed?.lng, fallback, addressText]);

  const widthClass = wrap || /\bmax-w-/.test(className) ? "" : "max-w-[120px]";

  return (
    <span
      className={
        wrap
          ? `block break-words ${className || "text-xs font-semibold text-ink"}`
          : `text-xs font-semibold text-ink truncate block ${widthClass} ${className}`
      }
      title={text}
    >
      {text}
    </span>
  );
};
