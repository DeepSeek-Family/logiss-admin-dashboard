import React, { useEffect, useRef, useState } from "react";
import { Loader2, MapPin, MapPinOff, Minus, Plus, RotateCcw } from "lucide-react";
import { loadGoogleMapsScript } from "@/shared/components/ui";
import { metersBetween } from "@/utils/googleDrivingRoute";
import { reverseGeocodeLngLat } from "@/utils/geofenceEngine";
import { MapLegend } from "@/shared/map/MapLegend";
import { legendFitPadding } from "@/shared/map/tripMarkers";
import type { IDriverTrackPoint } from "@/redux/api/driverTrackingApi";
import {
  formatLatLng,
  formatMph,
  formatPointTime,
  googleMapsPointUrl,
} from "../utils/trackHelpers";

const DEFAULT_CENTER = { lat: 37.5407, lng: -77.436 };
// Room at the top for the legend (QA round 3, R3-6).
const FIT_PADDING = legendFitPadding(40);
const COLOR_PRIMARY = "#2969CD";
const COLOR_START = "#0F6E56";
const COLOR_END = "#E5484D";
/** Segments shorter than this get no arrow (GPS repeat of the same spot). */
const MIN_ARROW_SEGMENT_METERS = 1;

const addressCache = new Map<string, string | null>();

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] || ch,
  );

const pointKey = (p: IDriverTrackPoint) => `${p.lat.toFixed(5)},${p.lng.toFixed(5)}`;

const infoContent = (
  point: IDriverTrackPoint,
  index: number,
  total: number,
  /** undefined = still looking it up; null = no street address. */
  address: string | null | undefined,
) => {
  const label =
    index === 0 ? "Start" : index === total - 1 ? "End" : `Point ${index + 1} of ${total}`;
  // Street address (server reverse geocode); while it loads, or when there is
  // none, the coordinates below are the location, labelled as GPS.
  const addressLine = `<div style="font-size:12px;color:#2A3340;margin-top:4px;">${escapeHtml(
    address === undefined ? "Looking up address…" : address || "No street address found",
  )}</div>`;
  return `
    <div style="font-family:Inter,system-ui,sans-serif;padding:2px;max-width:240px;">
      <div style="font-size:12px;color:#5F6B7A;">${escapeHtml(label)}</div>
      <div style="font-weight:600;font-size:14px;color:#121826;margin-top:2px;">${escapeHtml(formatPointTime(point.t))} · ${escapeHtml(formatMph(point.speedMph))}</div>
      ${addressLine}
      <div style="font-size:12px;color:#5F6B7A;margin-top:4px;">GPS ${escapeHtml(formatLatLng(point.lat, point.lng))}</div>
      <a href="${googleMapsPointUrl(point.lat, point.lng)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;font-size:12px;color:#2969CD;margin-top:6px;font-weight:600;">Open in Google Maps</a>
    </div>`;
};

interface DriverTrackMapProps {
  points: IDriverTrackPoint[];
  selectedIndex: number | null;
  onSelectPoint: (index: number | null) => void;
  loading?: boolean;
  /** Overlay message shown when there is nothing to draw (e.g. no data). */
  emptyMessage?: string | null;
}

export const DriverTrackMap: React.FC<DriverTrackMapProps> = ({
  points,
  selectedIndex,
  onSelectPoint,
  loading = false,
  emptyMessage = null,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const infoWindowRef = useRef<any>(null);
  const overlaysRef = useRef<any[]>([]);
  const highlightRef = useRef<any>(null);
  const onSelectRef = useRef(onSelectPoint);
  const selectionGenRef = useRef(0);

  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  useEffect(() => {
    onSelectRef.current = onSelectPoint;
  }, [onSelectPoint]);

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript()
      .then(() => {
        if (!active) return;
        if ((window as any).google?.maps) setScriptLoaded(true);
        else setLoadFailed(true);
      })
      .catch((err) => {
        console.warn("Google Maps script load error:", err);
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!scriptLoaded || !mapRef.current || mapInstanceRef.current) return;
    const google = (window as any).google;
    const map = new google.maps.Map(mapRef.current, {
      zoom: 11,
      center: DEFAULT_CENTER,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      zoomControl: false,
    });
    const infoWindow = new google.maps.InfoWindow();
    infoWindow.addListener("closeclick", () => onSelectRef.current(null));
    infoWindowRef.current = infoWindow;
    mapInstanceRef.current = map;
  }, [scriptLoaded]);

  const fitToTrack = React.useCallback(() => {
    const map = mapInstanceRef.current;
    const google = (window as any).google;
    if (!map || !google?.maps || points.length === 0) return;
    if (points.length === 1) {
      map.setCenter({ lat: points[0].lat, lng: points[0].lng });
      map.setZoom(15);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    points.forEach((p) => bounds.extend({ lat: p.lat, lng: p.lng }));
    map.fitBounds(bounds, FIT_PADDING);
  }, [points]);

  // Draw polyline + markers whenever the track changes.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!scriptLoaded || !map) return;
    const google = (window as any).google;

    overlaysRef.current.forEach((o) => o.setMap(null));
    overlaysRef.current = [];
    infoWindowRef.current?.close();

    if (points.length === 0) return;

    // Dot-to-dot line in recorded order, with an arrow in the middle of every
    // segment showing which way the driver moved (point i → point i+1).
    const path = points.map((p) => ({ lat: p.lat, lng: p.lng }));
    if (path.length > 1) {
      const segLengths = path.slice(1).map((p, i) => metersBetween(path[i], p));
      const total = segLengths.reduce((sum, len) => sum + len, 0);
      const arrow = {
        path: google.maps.SymbolPath.FORWARD_CLOSED_ARROW,
        scale: 3,
        fillColor: COLOR_PRIMARY,
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 1,
      };
      const icons: { icon: typeof arrow; offset: string }[] = [];
      let travelled = 0;
      segLengths.forEach((len) => {
        // Same spot twice (parked) has no direction to show.
        if (total > 0 && len >= MIN_ARROW_SEGMENT_METERS) {
          icons.push({ icon: arrow, offset: `${((travelled + len / 2) / total) * 100}%` });
        }
        travelled += len;
      });
      const line = new google.maps.Polyline({
        path,
        geodesic: false,
        strokeColor: COLOR_PRIMARY,
        strokeOpacity: 0.85,
        strokeWeight: 3,
        icons,
        zIndex: 5,
        map,
      });
      overlaysRef.current.push(line);
    }

    const lastIndex = points.length - 1;
    points.forEach((p, i) => {
      const isStart = i === 0;
      const isEnd = i === lastIndex && lastIndex > 0;
      const marker = new google.maps.Marker({
        position: { lat: p.lat, lng: p.lng },
        map,
        title: `${formatPointTime(p.t)} · ${formatMph(p.speedMph)}`,
        zIndex: isStart || isEnd ? 20 : 10,
        label:
          isStart || isEnd
            ? { text: isStart ? "S" : "E", color: "#FFFFFF", fontSize: "12px", fontWeight: "700" }
            : undefined,
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: isStart || isEnd ? 11 : 4,
          fillColor: isStart ? COLOR_START : isEnd ? COLOR_END : "#FFFFFF",
          fillOpacity: 1,
          strokeColor: isStart || isEnd ? "#FFFFFF" : COLOR_PRIMARY,
          strokeWeight: isStart || isEnd ? 2.5 : 2,
        },
      });
      marker.addListener("click", () => onSelectRef.current(i));
      overlaysRef.current.push(marker);
    });

    fitToTrack();
  }, [scriptLoaded, points, fitToTrack]);

  // Highlight the selected point and open its info window.
  useEffect(() => {
    const map = mapInstanceRef.current;
    const infoWindow = infoWindowRef.current;
    if (!scriptLoaded || !map || !infoWindow) return;
    const google = (window as any).google;

    highlightRef.current?.setMap(null);
    highlightRef.current = null;
    const gen = ++selectionGenRef.current;

    const point = selectedIndex != null ? points[selectedIndex] : undefined;
    if (!point || selectedIndex == null) {
      infoWindow.close();
      return;
    }

    const position = { lat: point.lat, lng: point.lng };
    const highlight = new google.maps.Marker({
      position,
      map,
      zIndex: 30,
      icon: {
        path: google.maps.SymbolPath.CIRCLE,
        scale: 9,
        fillColor: COLOR_PRIMARY,
        fillOpacity: 1,
        strokeColor: "#FFFFFF",
        strokeWeight: 3,
      },
    });
    highlight.addListener("click", () => infoWindow.open({ map, anchor: highlight }));
    highlightRef.current = highlight;

    const key = pointKey(point);
    infoWindow.setContent(
      infoContent(
        point,
        selectedIndex,
        points.length,
        addressCache.has(key) ? (addressCache.get(key) ?? null) : undefined,
      ),
    );
    infoWindow.open({ map, anchor: highlight });
    if (!map.getBounds()?.contains(position)) map.panTo(position);

    if (!addressCache.has(key)) {
      // Server first (backend key), then Nominatim / browser Geocoder.
      void reverseGeocodeLngLat(point.lng, point.lat)
        .then((address) => {
          addressCache.set(key, address);
          if (gen !== selectionGenRef.current) return;
          infoWindow.setContent(infoContent(point, selectedIndex, points.length, address));
        })
        .catch(() => {
          /* Geocoding is optional; coordinates are already shown. */
        });
    }
  }, [scriptLoaded, points, selectedIndex]);

  useEffect(
    () => () => {
      overlaysRef.current.forEach((o) => o.setMap(null));
      highlightRef.current?.setMap(null);
    },
    [],
  );

  const zoomBy = (delta: number) => {
    const map = mapInstanceRef.current;
    if (map) map.setZoom((map.getZoom() || 11) + delta);
  };

  return (
    <div className="relative h-full min-h-[420px] bg-bg">
      <div ref={mapRef} className="w-full h-full" />

      {scriptLoaded && points.length > 0 && (
        <MapLegend
          shown={{
            trackStart: true,
            trackEnd: points.length > 1,
            trackPoint: points.length > 2,
          }}
        />
      )}

      {!scriptLoaded && !loadFailed && (
        <div className="absolute inset-0 bg-white/80 backdrop-blur-sm flex flex-col items-center justify-center gap-2 z-10">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
          <p className="text-xs font-medium text-ink-4">Loading Google Maps...</p>
        </div>
      )}

      {loadFailed && (
        <div className="absolute inset-0 bg-bg flex flex-col items-center justify-center p-4 text-center z-10">
          <MapPin size={24} className="text-urgent opacity-40 mb-2" />
          <p className="text-xs font-semibold text-ink">Google Maps Unavailable</p>
          <p className="text-xs text-ink-4 mt-0.5">
            Check VITE_GOOGLE_MAPS — the browser key needs Maps JavaScript API for this site
          </p>
        </div>
      )}

      {scriptLoaded && loading && (
        <div className="absolute inset-0 bg-white/60 flex flex-col items-center justify-center gap-2 z-10">
          <Loader2 className="w-7 h-7 text-primary animate-spin" />
          <p className="text-xs font-medium text-ink-4">Loading track…</p>
        </div>
      )}

      {scriptLoaded && !loading && emptyMessage && (
        <div className="absolute inset-x-0 top-4 flex justify-center z-10 pointer-events-none">
          <div className="flex items-center gap-2 rounded-lg border border-line-2 bg-white px-3 py-2 shadow-md">
            <MapPinOff size={14} className="text-ink-4" />
            <span className="text-xs font-medium text-ink-3">{emptyMessage}</span>
          </div>
        </div>
      )}

      <div className="absolute top-3 right-3 flex flex-col gap-1 z-10">
        <button
          type="button"
          onClick={() => zoomBy(1)}
          title="Zoom In"
          className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
        >
          <Plus size={14} />
        </button>
        <button
          type="button"
          onClick={() => zoomBy(-1)}
          title="Zoom Out"
          className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
        >
          <Minus size={14} />
        </button>
        <button
          type="button"
          onClick={fitToTrack}
          title="Fit track"
          className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
        >
          <RotateCcw size={13} />
        </button>
      </div>
    </div>
  );
};
