import React, { useEffect, useRef, useState } from "react";
import { loadGoogleMapsScript } from "@/shared/components/ui";
import { MAPS_AUTH_FAILURE_EVENT, mapsAuthFailed } from "@/shared/components/ui/GoogleAddressInput";
import { useGetLiveDriversQuery, type ILiveDriver } from "@/redux/api/driverTrackingApi";
import { createDirectionalRoutePolyline, getDrivingRoutePath } from "@/utils/googleDrivingRoute";
import { parseRouteCoordinate } from "@/utils/googleMaps";
import { labelledCoordinates, reverseGeocodeLngLat } from "@/utils/geofenceEngine";
import {
  MAP_COLORS,
  legendFitPadding,
  tripPinMarkerOptions,
  tripPinSpec,
  type TripPinKind,
} from "@/shared/map/tripMarkers";
import { MapLegend } from "@/shared/map/MapLegend";

/**
 * QA-15: the dispatch map. Was a drawing (grid + one curved line, drivers at
 * made-up spots). Now the Google map with every working driver at their real
 * last position (live = green / blue, older = grey "last known" with its
 * time), and the selected trip's pickup, drop-off and driving route.
 */

interface TripMapProps {
  drivers: any[];
  trips: any[];
  selectedDriver: any;
  selectedTrip?: any;
  setSelectedTripId: (id: string) => void;
  /** Extra classes for the outer box (e.g. a fixed height on Operations). */
  className?: string;
}

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] || ch,
  );

const infoHtml = (title: string, lines: string[]) => `
  <div style="font-family: sans-serif; padding: 4px; max-width: 240px;">
    <div style="font-weight: 600; font-size: 13px; color: #111;">${escapeHtml(title)}</div>
    ${lines.map((l) => `<div style="font-size: 12px; color: #333; margin-top: 3px;">${escapeHtml(l)}</div>`).join("")}
  </div>`;

/** Positions refresh this often (the driver app shares about every 15 s). */
const POLL_MS = 15_000;
const DEFAULT_CENTER = { lat: 37.5407, lng: -77.436 };

const ageText = (seconds: number) =>
  seconds < 60
    ? `${seconds}s ago`
    : seconds < 3600
      ? `${Math.round(seconds / 60)} min ago`
      : `${Math.round(seconds / 3600)} h ago`;

const markerColor = (d: ILiveDriver) =>
  !d.location?.live ? "#9CA3AF" : d.trip ? "#0F6E56" : "#2969CD";

export const TripMap: React.FC<TripMapProps> = ({
  selectedTrip,
  setSelectedTripId,
  className = "",
}) => {
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const driverMarkersRef = useRef<any[]>([]);
  const tripLayerRef = useRef<any[]>([]);
  const fittedRef = useRef(false);
  const infoWindowRef = useRef<any>(null);
  const infoGenRef = useRef(0);
  const [mapError, setMapError] = useState<string | null>(null);
  // QA round 6 #12: the map is created after the Maps script loads, so the
  // driver and trip layers must redraw once it exists. Focus Mode mounts this
  // with a trip already selected; the trip layer ran before the map was there
  // and never ran again: no pickup/drop-off pins and no route.
  const [mapReady, setMapReady] = useState(false);
  const { data } = useGetLiveDriversQuery(undefined, { pollingInterval: POLL_MS });
  const liveDrivers = data?.drivers ?? [];

  // Google refused the key on this website: say it, not a grey box.
  useEffect(() => {
    const KEY_ERROR = `Google Maps refused the API key for ${window.location.host}. The key owner must allow this domain and enable Maps JavaScript + Routes API.`;
    if (mapsAuthFailed()) setMapError(KEY_ERROR);
    const onFail = () => setMapError(KEY_ERROR);
    window.addEventListener(MAPS_AUTH_FAILURE_EVENT, onFail);
    return () => window.removeEventListener(MAPS_AUTH_FAILURE_EVENT, onFail);
  }, []);

  // Map once.
  useEffect(() => {
    let active = true;
    loadGoogleMapsScript()
      .then(() => {
        const google = (window as any).google;
        if (!active || !mapDivRef.current) return;
        if (!google?.maps) {
          setMapError("Google Maps did not load (check the Maps API key for this website).");
          return;
        }
        mapRef.current = new google.maps.Map(mapDivRef.current, {
          center: DEFAULT_CENTER,
          zoom: 10,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
        });
        infoWindowRef.current = new google.maps.InfoWindow();
        setMapReady(true);
      })
      .catch(
        () =>
          active &&
          setMapError("Google Maps did not load (check the Maps API key for this website)."),
      );
    return () => {
      active = false;
    };
  }, []);

  // Drivers.
  useEffect(() => {
    const google = (window as any).google;
    const map = mapRef.current;
    if (!google?.maps || !map) return;
    driverMarkersRef.current.forEach((m) => m.setMap(null));
    driverMarkersRef.current = [];
    const bounds = new google.maps.LatLngBounds();
    for (const d of liveDrivers) {
      if (!d.location) continue;
      const position = { lat: d.location.lat, lng: d.location.lng };
      bounds.extend(position);
      const marker = new google.maps.Marker({
        position,
        map,
        title: `${d.name} · ${d.location.live ? "live" : "last known"} ${ageText(d.location.ageSeconds)}${d.trip ? ` · trip ${d.trip.status}` : d.onDuty ? " · available" : ""}`,
        label: {
          text: d.name
            .split(/\s+/)
            .map((p) => p[0])
            .join("")
            .slice(0, 2)
            .toUpperCase(),
          color: "#FFFFFF",
          fontSize: "10px",
          fontWeight: "600",
        },
        icon: {
          path: google.maps.SymbolPath.CIRCLE,
          scale: 13,
          fillColor: markerColor(d),
          fillOpacity: 1,
          strokeColor: MAP_COLORS.driverRing,
          strokeWeight: 2,
        },
        zIndex: d.location.live ? 2 : 1,
      });
      marker.addListener("click", () => {
        if (d.trip) setSelectedTripId(d.trip.bookingId);
        const info = infoWindowRef.current;
        const fix = d.location;
        if (!info || !fix) return;
        const gen = ++infoGenRef.current;
        const status = `${fix.live ? "Live" : "Last known"} · ${ageText(fix.ageSeconds)}${d.trip ? ` · trip ${d.trip.status}` : d.onDuty ? " · available" : ""}`;
        info.setContent(infoHtml(d.name, [status, "Looking up address…"]));
        info.open(map, marker);
        void reverseGeocodeLngLat(fix.lng, fix.lat).then((address) => {
          if (gen !== infoGenRef.current) return;
          info.setContent(
            infoHtml(d.name, [status, address || labelledCoordinates(fix.lat, fix.lng)]),
          );
        });
      });
      driverMarkersRef.current.push(marker);
    }
    // First data: show every driver; later refreshes keep the dispatcher's view.
    if (!fittedRef.current && !bounds.isEmpty()) {
      fittedRef.current = true;
      map.fitBounds(bounds, legendFitPadding(40));
    }
  }, [liveDrivers, setSelectedTripId, mapReady]);

  // Selected trip: pickup, drop-off, driving route.
  const pickupKey = JSON.stringify(selectedTrip?.pickupLocationRaw ?? null);
  const dropKey = JSON.stringify(selectedTrip?.dropOffLocationRaw ?? null);
  useEffect(() => {
    const google = (window as any).google;
    const map = mapRef.current;
    tripLayerRef.current.forEach((l) => l?.setMap(null));
    tripLayerRef.current = [];
    if (!google?.maps || !map || !selectedTrip) return;
    const pickup = parseRouteCoordinate(selectedTrip.pickupLocationRaw);
    const drop = parseRouteCoordinate(selectedTrip.dropOffLocationRaw);
    if (!pickup || !drop) return;
    let active = true;
    const dot = (
      position: { lat: number; lng: number },
      kind: TripPinKind,
      stored: string | undefined,
    ) => {
      const label = tripPinSpec(kind).name;
      const marker = new google.maps.Marker({
        ...tripPinMarkerOptions(google, kind, { position, address: stored }),
        map,
      });
      // Click: the booked street address, else a lookup, else labelled GPS.
      marker.addListener("click", () => {
        const info = infoWindowRef.current;
        if (!info) return;
        const gen = ++infoGenRef.current;
        info.setContent(infoHtml(label, [stored || "Looking up address…"]));
        info.open(map, marker);
        if (stored) return;
        void reverseGeocodeLngLat(position.lng, position.lat).then((address) => {
          if (gen !== infoGenRef.current) return;
          info.setContent(
            infoHtml(label, [address || labelledCoordinates(position.lat, position.lng)]),
          );
        });
      });
      return marker;
    };
    tripLayerRef.current.push(
      dot(pickup, "pickup", selectedTrip.pickupAddressText),
      dot(drop, "dropoff", selectedTrip.dropoffAddressText),
    );
    void getDrivingRoutePath(google, [pickup, drop]).then((path) => {
      if (!active) return;
      const line = createDirectionalRoutePolyline(google, map, path, "#2969CD");
      tripLayerRef.current.push(line);
      const bounds = new google.maps.LatLngBounds();
      path.forEach((p) => bounds.extend(p));
      map.fitBounds(bounds, legendFitPadding(40));
    });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedTrip?.id, pickupKey, dropKey, mapReady]);

  const hasTripPins = Boolean(
    selectedTrip &&
    parseRouteCoordinate(selectedTrip.pickupLocationRaw) &&
    parseRouteCoordinate(selectedTrip.dropOffLocationRaw),
  );
  const live = liveDrivers.filter((d) => d.location?.live).length;
  const lastKnown = liveDrivers.filter((d) => d.location && !d.location.live).length;
  const noFix = liveDrivers.filter((d) => !d.location).length;

  return (
    <div
      className={`relative bg-bg rounded-xl border border-line-2 overflow-hidden min-h-[260px] ${className}`}
    >
      <div ref={mapDivRef} className="absolute inset-0" />
      {!mapError ? (
        <MapLegend
          shown={{
            pickup: hasTripPins,
            dropoff: hasTripPins,
            driver: liveDrivers.some((d) => d.location),
          }}
        />
      ) : null}
      {mapError ? (
        <div className="absolute inset-0 flex items-center justify-center bg-white/90 p-6 text-center text-xs text-urgent">
          {mapError}
        </div>
      ) : null}
      <div className="absolute bottom-2 left-2 rounded-lg bg-white/95 px-2.5 py-1.5 text-xs text-ink-3 shadow-sm border border-line-2">
        <span className="font-semibold text-ink">{live}</span> live ·{" "}
        <span className="font-semibold text-ink">{lastKnown}</span> last known
        {noFix ? (
          <>
            {" "}
            · <span className="font-semibold text-ink">{noFix}</span> no location yet
          </>
        ) : null}
      </div>
    </div>
  );
};
