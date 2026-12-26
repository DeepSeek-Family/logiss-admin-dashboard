import React, { useMemo, useEffect, useRef, useState } from "react";
import {
  Plus,
  Minus,
  MapPin,
  Navigation,
  Truck,
  ExternalLink,
  X,
  MousePointerClick,
  Clock,
  Loader2,
  RotateCcw,
} from "lucide-react";
import { Card, Avatar, TripStatusBadge, loadGoogleMapsScript } from "@/shared/components/ui";
import { formatWallClock, formatShortDate, money, formatTripId } from "@/utils/helpers";
import {
  parseLatLng,
  extractBookingStopsCoords,
  fareTotal,
  tripVehicleDisplay,
  tripVehicleLine,
  tripVehicleStatusLabel,
} from "@/features/bookings/utils/helpers";
import {
  createDirectionalRoutePolyline,
  getDrivingRouteDetails,
  type DrivingRouteDetails,
} from "@/utils/googleDrivingRoute";
import { labelledCoordinates, reverseGeocodeLngLat } from "@/utils/geofenceEngine";
import { RouteLocationLabel } from "@/features/bookings/components/RouteLocationLabel";
import { legendFitPadding, tripPinMarkerOptions } from "@/shared/map/tripMarkers";
import { MapLegend } from "@/shared/map/MapLegend";

type LatLng = { lat: number; lng: number };

const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch] || ch,
  );

/**
 * Street address of a trip place: the text saved with the booking, else a
 * reverse geocode of its point (server first), else the coordinates, labelled.
 */
const resolvePlaceText = async (stored: string | undefined, point: LatLng | null) => {
  if (stored) return stored;
  if (!point) return "N/A";
  const address = await reverseGeocodeLngLat(point.lng, point.lat);
  return address || labelledCoordinates(point.lat, point.lng);
};

/** Pickup / stop / drop-off points of a trip ([lng, lat] stored, read as such). */
const tripPoints = (t: any) => ({
  pickup: parseLatLng(t.pickupLocationRaw || t.pickupLocation || t.pickup),
  dropoff: parseLatLng(t.dropOffLocationRaw || t.dropOffLocation || t.dropoff),
  stops: extractBookingStopsCoords(t),
});

const formatRouteDuration = (seconds: number | null): string => {
  if (seconds == null) return "—";
  const minutes = Math.max(1, Math.round(seconds / 60));
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const remainder = minutes % 60;
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`;
};

const getTrafficCondition = (route: DrivingRouteDetails | null, loading = false) => {
  if (!route) {
    return {
      label: loading ? "Checking traffic…" : "No route selected",
      className: "bg-bg text-ink-4 border-line-2",
    };
  }
  if (!route.trafficAware || !route.staticDurationSeconds || !route.durationSeconds) {
    return { label: "Live traffic unavailable", className: "bg-bg text-ink-4 border-line-2" };
  }
  const ratio = route.durationSeconds / route.staticDurationSeconds;
  if (ratio <= 1.08) {
    return { label: "Traffic flowing normally", className: "bg-accent-light text-accent border-accent/20" };
  }
  if (ratio <= 1.25) {
    return { label: "Moderate traffic", className: "bg-warning-light text-warning-dark border-warning/20" };
  }
  return { label: "Heavy traffic", className: "bg-urgent-light text-urgent border-urgent/20" };
};

interface TripHistoryMapProps {
  trips: any[];
  drivers: any[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onOpenDetails?: (id: string) => void;
  onClose?: () => void;
  /** Plot every passed trip (used on the dispatch/bookings screen). Default plots history only. */
  plotAll?: boolean;
  title?: string;
  /** All trips the list has; the map shows only this page of them. */
  totalCount?: number;
  /** Scroll the list to the trip shown on the map. */
  onShowRow?: (id: string) => void;
}

export const TripHistoryMap: React.FC<TripHistoryMapProps> = ({
  trips,
  drivers,
  selectedId,
  onSelect,
  onOpenDetails,
  onClose,
  plotAll = false,
  title = "Trip Map",
  totalCount,
  onShowRow,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const polylinesRef = useRef<any[]>([]);
  const routeDrawGenRef = useRef(0);
  const infoWindowRef = useRef<any>(null);
  /** Bumped on every info window open, so a late address lookup can't overwrite a newer one. */
  const infoGenRef = useRef(0);

  const [scriptLoaded, setScriptLoaded] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [routeDetails, setRouteDetails] = useState<DrivingRouteDetails | null>(null);
  const [routeDetailsLoading, setRouteDetailsLoading] = useState(false);

  const driverById = useMemo(() => {
    const m: Record<string, any> = {};
    (drivers || []).forEach((d) => {
      m[String(d.id)] = d;
    });
    return m;
  }, [drivers]);

  const historyTrips = useMemo(
    () =>
      (trips || []).filter(
        (t: any) => t?.scheduledTime && (plotAll || t.status !== "pending_review" || t.driverId),
      ),
    [trips, plotAll],
  );

  const selected = selectedId ? historyTrips.find((t: any) => t.id === selectedId) : null;

  /** Legend: the selected trip's places, plus a dot for every other trip. */
  const legendShown = useMemo(() => {
    const sel = selected ? tripPoints(selected) : null;
    return {
      pickup: Boolean(sel?.pickup),
      stop: Boolean(sel?.stops.length),
      dropoff: Boolean(sel?.dropoff),
      otherTrip: historyTrips.some((t: any) => {
        if (t.id === selectedId) return false;
        const p = tripPoints(t);
        return Boolean(p.pickup || p.dropoff);
      }),
    };
  }, [selected, selectedId, historyTrips]);
  const selDriver = selected?.driverId ? driverById[String(selected.driverId)] : null;

  // QA 2026-12-22 (C): from the server's status (it used to say "Staged at
  // pickup" for any trip with a driver, even a week ahead).
  const vehicleStatusLabel = tripVehicleStatusLabel(selected, Boolean(selected?.driverId));

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript()
      .then(() => {
        if (!active) return;
        if ((window as any).google?.maps) {
          setScriptLoaded(true);
        } else {
          setLoadFailed(true);
        }
      })
      .catch((err) => {
        console.warn("Google Maps script load error:", err);
        if (active) setLoadFailed(true);
      });
    return () => {
      active = false;
    };
  }, []);

  // Initialize Map Instance once script is loaded
  useEffect(() => {
    if (!scriptLoaded || !mapRef.current || mapInstanceRef.current) return;

    const google = (window as any).google;
    const defaultCenter = { lat: 37.5407, lng: -77.436 };

    const map = new google.maps.Map(mapRef.current, {
      zoom: 12,
      center: defaultCenter,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
      zoomControl: false,
    });

    infoWindowRef.current = new google.maps.InfoWindow();
    if (google.maps.TrafficLayer) {
      new google.maps.TrafficLayer().setMap(map);
    }
    mapInstanceRef.current = map;
  }, [scriptLoaded]);

  // Update Markers, Polyline, and Bounds when trips or selectedId changes
  useEffect(() => {
    if (!mapInstanceRef.current || !scriptLoaded) return;
    const map = mapInstanceRef.current;
    const google = (window as any).google;

    // Clear existing markers & polylines
    markersRef.current.forEach((m) => m.setMap(null));
    markersRef.current = [];
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];

    const bounds = new google.maps.LatLngBounds();
    let validCount = 0;
    setRouteDetails(null);
    setRouteDetailsLoading(Boolean(selectedId));

    /** Info window for one place: stored address at once, else looked up. */
    const openPlaceInfo = (marker: any, label: string, stored: string | undefined, point: LatLng) => {
      const info = infoWindowRef.current;
      if (!info) return;
      const gen = ++infoGenRef.current;
      const render = (text: string) => `
        <div style="font-family: sans-serif; padding: 4px; max-width: 240px;">
          <div style="font-weight: 600; font-size: 13px; color: #111;">${escapeHtml(label)}</div>
          <div style="font-size: 12px; color: #333; margin-top: 4px;">${escapeHtml(text)}</div>
        </div>`;
      info.setContent(render(stored || "Looking up address…"));
      info.open(map, marker);
      if (stored) return;
      void resolvePlaceText(undefined, point).then((text) => {
        if (gen === infoGenRef.current) info.setContent(render(text));
      });
    };

    historyTrips.forEach((t: any) => {
      const { pickup: pCoord, dropoff: dCoord, stops: stopsCoords } = tripPoints(t);

      const isSel = t.id === selectedId;

      if (isSel) {
        const path: any[] = [];
        if (pCoord) {
          path.push(pCoord);
          bounds.extend(pCoord);
          validCount++;

          const pMarker = new google.maps.Marker({
            ...tripPinMarkerOptions(google, "pickup", {
              position: pCoord,
              address: t.pickupAddressText,
              time: formatWallClock(t.scheduledTime),
            }),
            map,
          });
          pMarker.addListener("click", () =>
            openPlaceInfo(pMarker, "Pickup", t.pickupAddressText, pCoord),
          );
          markersRef.current.push(pMarker);
        }

        stopsCoords.forEach((sCoord, idx) => {
          path.push(sCoord);
          bounds.extend(sCoord);
          validCount++;

          const sMarker = new google.maps.Marker({
            ...tripPinMarkerOptions(google, "stop", {
              position: sCoord,
              index: idx,
              address: idx === 0 ? t.stopAddressText : undefined,
            }),
            map,
          });
          sMarker.addListener("click", () =>
            openPlaceInfo(
              sMarker,
              `Stop ${idx + 1}`,
              idx === 0 ? t.stopAddressText : undefined,
              sCoord,
            ),
          );
          markersRef.current.push(sMarker);
        });

        if (dCoord) {
          path.push(dCoord);
          bounds.extend(dCoord);
          validCount++;

          const dMarker = new google.maps.Marker({
            ...tripPinMarkerOptions(google, "dropoff", {
              position: dCoord,
              address: t.dropoffAddressText,
              time: t.appointmentTime ? `Appt ${t.appointmentTime}` : undefined,
            }),
            map,
          });
          dMarker.addListener("click", () =>
            openPlaceInfo(dMarker, "Drop-off", t.dropoffAddressText, dCoord),
          );
          markersRef.current.push(dMarker);
        }

        if (path.length > 1) {
          const waypointPath = [...path];
          const drawGen = ++routeDrawGenRef.current;
          const initialLine = createDirectionalRoutePolyline(google, map, waypointPath);
          if (initialLine) polylinesRef.current.push(initialLine);
          void getDrivingRouteDetails(google, waypointPath).then((details) => {
            if (drawGen !== routeDrawGenRef.current || !mapInstanceRef.current) return;
            setRouteDetails(details);
            setRouteDetailsLoading(false);
            const routePath = details.path;
            if (routePath.length <= waypointPath.length) return;
            polylinesRef.current.forEach((p) => p.setMap(null));
            polylinesRef.current = [];
            const polyline = createDirectionalRoutePolyline(google, map, routePath);
            if (polyline) polylinesRef.current.push(polyline);
            const routeBounds = new google.maps.LatLngBounds();
            routePath.forEach((pt) => routeBounds.extend(pt));
            map.fitBounds(routeBounds, legendFitPadding(40));
          });
        } else if (isSel) {
          setRouteDetailsLoading(false);
        }
      } else {
        // Plot non-selected trips
        const mainCoord = pCoord || dCoord;
        if (mainCoord) {
          bounds.extend(mainCoord);
          validCount++;

          const marker = new google.maps.Marker({
            position: mainCoord,
            map,
            title: `${t.rider?.name || "Trip"} · ${formatWallClock(t.scheduledTime)}`,
            icon: {
              path: google.maps.SymbolPath.CIRCLE,
              scale: 6,
              fillColor: ["completed"].includes(t.status)
                ? "#10B981"
                : ["in_trip", "en_route"].includes(t.status)
                  ? "#EF4444"
                  : "#2969CD",
              fillOpacity: 0.75,
              strokeColor: "#FFFFFF",
              strokeWeight: 1.5,
            },
          });

          marker.addListener("click", () => {
            onSelect(t.id);
            const info = infoWindowRef.current;
            if (!info) return;
            const gen = ++infoGenRef.current;
            const stopsText = stopsCoords.length
              ? `<div style="font-size:12px; margin-top:2px;"><b>Stops:</b> ${stopsCoords.length} stop(s)</div>`
              : "";
            const render = (pickupText: string, dropoffText: string) => `
                <div style="font-family: sans-serif; padding: 4px; max-width: 240px;">
                  <div style="font-weight: 600; font-size: 13px; color: #111;">${escapeHtml(t.rider?.name || "Rider")}</div>
                  <div style="font-size: 12px; color: #666; margin-top: 2px;">#${escapeHtml(String(t.id))} · ${escapeHtml(formatWallClock(t.scheduledTime))}</div>
                  <div style="font-size: 12px; margin-top: 6px;"><b>Pickup:</b> ${escapeHtml(pickupText)}</div>
                  ${stopsText}
                  <div style="font-size: 12px; margin-top: 2px;"><b>Drop-off:</b> ${escapeHtml(dropoffText)}</div>
                </div>
              `;
            const loading = "Looking up address…";
            info.setContent(
              render(
                t.pickupAddressText || (pCoord ? loading : "N/A"),
                t.dropoffAddressText || (dCoord ? loading : "N/A"),
              ),
            );
            info.open(map, marker);
            if (t.pickupAddressText && t.dropoffAddressText) return;
            void Promise.all([
              resolvePlaceText(t.pickupAddressText, pCoord),
              resolvePlaceText(t.dropoffAddressText, dCoord),
            ]).then(([pickupText, dropoffText]) => {
              if (gen === infoGenRef.current) info.setContent(render(pickupText, dropoffText));
            });
          });

          markersRef.current.push(marker);
        }
      }
    });

    if (validCount > 0) {
      map.fitBounds(bounds, legendFitPadding(40));
      if (validCount === 1) {
        const listener = google.maps.event.addListenerOnce(map, "bounds_changed", () => {
          if (map.getZoom() > 15) map.setZoom(14);
        });
        return () => google.maps.event.removeListener(listener);
      }
    }
  }, [scriptLoaded, historyTrips, selectedId, onSelect]);

  const handleZoomIn = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setZoom((mapInstanceRef.current.getZoom() || 12) + 1);
    }
  };

  const handleZoomOut = () => {
    if (mapInstanceRef.current) {
      mapInstanceRef.current.setZoom((mapInstanceRef.current.getZoom() || 12) - 1);
    }
  };

  const handleReset = () => {
    if (!mapInstanceRef.current || !(window as any).google?.maps) return;
    const google = (window as any).google;
    const bounds = new google.maps.LatLngBounds();
    const plotted: LatLng[] = [];
    // Same points the map shows: the selected trip's places, or every trip's main point.
    const selectedTrip = selectedId ? historyTrips.find((t: any) => t.id === selectedId) : null;
    (selectedTrip ? [selectedTrip] : historyTrips).forEach((t: any) => {
      const { pickup, dropoff, stops } = tripPoints(t);
      const points = selectedTrip ? [pickup, ...stops, dropoff] : [pickup || dropoff];
      points.forEach((p) => {
        if (p) plotted.push(p);
      });
    });
    plotted.forEach((p) => bounds.extend(p));
    if (plotted.length === 1) {
      mapInstanceRef.current.setCenter(plotted[0]);
      mapInstanceRef.current.setZoom(14);
    } else if (plotted.length > 1) {
      mapInstanceRef.current.fitBounds(bounds, legendFitPadding(40));
    }
  };

  const trafficCondition = getTrafficCondition(routeDetails, routeDetailsLoading);
  const trafficDelaySeconds =
    routeDetails?.trafficAware &&
    routeDetails.durationSeconds != null &&
    routeDetails.staticDurationSeconds != null
      ? Math.max(0, routeDetails.durationSeconds - routeDetails.staticDurationSeconds)
      : null;

  return (
    <div className="w-full xl:w-[360px] shrink-0 xl:sticky xl:top-4 flex flex-col gap-4 xl:h-[calc(100vh-9rem)]">
      {/* Map Card */}
      <Card className="overflow-hidden p-0 shrink-0">
        <div className="flex items-center justify-between px-4 py-3 border-b border-line-2">
          <div className="flex items-center gap-2">
            <Navigation size={14} className="text-primary" />
            <h3 className="text-sm font-semibold text-ink">{title}</h3>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-semibold text-ink-4 bg-bg px-2 py-0.5 rounded-full border border-line-2">
              {totalCount != null && totalCount > historyTrips.length
                ? `${historyTrips.length} of ${totalCount} trips (this page)`
                : `${historyTrips.length} trips`}
            </span>
            {onClose && (
              <button
                onClick={onClose}
                title="Hide map"
                className="w-7 h-7 rounded-lg flex items-center justify-center text-ink-4 hover:text-ink hover:bg-bg border border-line-2 transition-colors"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        <div className="relative overflow-hidden h-[360px] bg-bg">
          <div ref={mapRef} className="w-full h-full" />

          {scriptLoaded && <MapLegend shown={legendShown} />}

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

          <div className="absolute top-3 right-3 flex flex-col gap-1 z-10">
            <button
              onClick={handleZoomIn}
              title="Zoom In"
              className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
            >
              <Plus size={14} />
            </button>
            <button
              onClick={handleZoomOut}
              title="Zoom Out"
              className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
            >
              <Minus size={14} />
            </button>
            <button
              onClick={handleReset}
              title="Reset View"
              className="w-7 h-7 bg-white rounded-lg border border-line-2 flex items-center justify-center text-ink hover:bg-bg shadow-sm"
            >
              <RotateCcw size={13} />
            </button>
          </div>
        </div>
      </Card>

      {/* Detail card — fills the remaining space below the map */}
      <Card className="flex-1 min-h-0 overflow-y-auto p-0">
        {selected ? (
          <div className="p-4">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Avatar initials={selected?.rider?.initials || "?"} size="sm" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink truncate">
                    {selected?.rider?.name || "Unknown"}
                  </p>
                  <p className="text-xs text-ink-4">
                    {formatTripId(selected.id)} · {formatShortDate(selected.scheduledTime)} ·{" "}
                    {formatWallClock(selected.scheduledTime)}
                  </p>
                </div>
              </div>
              <button
                onClick={() => onSelect(null)}
                className="p-1.5 text-ink-4 hover:text-ink rounded-lg hover:bg-bg shrink-0"
              >
                <X size={15} />
              </button>
            </div>

            {/* Vehicle status */}
            <div className="flex items-center gap-2.5 p-3 rounded-xl bg-primary/5 border border-primary/15 mb-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Truck size={15} className="text-primary" />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate">
                  {selDriver ? selDriver.name : "Unassigned"}
                </p>
                <p className="text-xs text-ink-4">
                  {/* QA 2026-12-22 bug 6: never a bare "·". */}
                  {tripVehicleLine(tripVehicleDisplay(selected, selDriver), ["label", "type", "plate"])}
                </p>
              </div>
              <span className="ml-auto text-xs font-semibold text-primary bg-white px-2 py-1 rounded-full border border-primary/20 whitespace-nowrap">
                {vehicleStatusLabel}
              </span>
            </div>

            {/* Route */}
            <div className="relative pl-1 space-y-3 mb-3">
              <div className="flex items-start gap-2.5">
                <div className="w-3 h-3 rounded-full border-2 border-primary bg-white shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs text-ink-4">Pickup</p>
                  <RouteLocationLabel
                    key={`p-${selected.id}`}
                    wrap
                    locationRaw={selected.pickupLocationRaw}
                    displayFallback={selected.pickupAddressText || selected.pickup}
                    className="text-xs font-medium text-ink leading-snug"
                  />
                </div>
              </div>
              {selected.stop && (
                <div className="flex items-start gap-2.5">
                  <div className="w-3 h-3 rounded-full border-2 border-warning bg-white shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="text-xs text-ink-4">Stop</p>
                    <p className="text-xs font-medium text-ink leading-snug">{selected.stop}</p>
                  </div>
                </div>
              )}
              {Array.isArray(selected.stops) &&
                selected.stops.map((s: string, i: number) => (
                  <div key={i} className="flex items-start gap-2.5">
                    <div className="w-3 h-3 rounded-full border-2 border-warning bg-white shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <p className="text-xs text-ink-4">Stop {i + 1}</p>
                      <RouteLocationLabel
                        key={`s-${selected.id}-${i}`}
                        wrap
                        locationRaw={s}
                        displayFallback={(i === 0 && selected.stopAddressText) || s}
                        className="text-xs font-medium text-ink leading-snug"
                      />
                    </div>
                  </div>
                ))}
              <div className="flex items-start gap-2.5">
                <MapPin size={13} className="text-urgent shrink-0 mt-0.5" />
                <div className="min-w-0">
                  <p className="text-xs text-ink-4">Drop-off</p>
                  <RouteLocationLabel
                    key={`d-${selected.id}`}
                    wrap
                    locationRaw={selected.dropOffLocationRaw}
                    displayFallback={selected.dropoffAddressText || selected.dropoff}
                    className="text-xs font-medium text-ink leading-snug"
                  />
                </div>
              </div>
            </div>

            {/* Live route estimate */}
            <div className="mb-3 rounded-xl border border-line-2 bg-white p-3">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-ink-3">
                  Live route estimate
                </p>
                {routeDetailsLoading ? (
                  <span className="inline-flex items-center gap-1 text-xs text-ink-4">
                    <Loader2 size={12} className="animate-spin" /> Calculating
                  </span>
                ) : null}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg bg-bg px-2.5 py-2">
                  <p className="text-xs text-ink-4">Driving distance</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {routeDetails?.distanceMeters != null
                      ? `${(routeDetails.distanceMeters / 1609.344).toFixed(1)} mi`
                      : "—"}
                  </p>
                </div>
                <div className="rounded-lg bg-bg px-2.5 py-2">
                  <p className="text-xs text-ink-4">ETA with traffic</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {formatRouteDuration(routeDetails?.durationSeconds ?? null)}
                  </p>
                </div>
                <div className="rounded-lg bg-bg px-2.5 py-2">
                  <p className="text-xs text-ink-4">Typical drive time</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {formatRouteDuration(
                      routeDetails?.staticDurationSeconds ?? routeDetails?.durationSeconds ?? null,
                    )}
                  </p>
                </div>
                <div className="rounded-lg bg-bg px-2.5 py-2">
                  <p className="text-xs text-ink-4">Traffic delay</p>
                  <p className="mt-0.5 text-sm font-semibold tabular-nums text-ink">
                    {trafficDelaySeconds == null
                      ? "—"
                      : trafficDelaySeconds < 60
                        ? "No delay"
                        : `+${formatRouteDuration(trafficDelaySeconds)}`}
                  </p>
                </div>
              </div>
              <div
                className={`mt-2 flex items-center justify-between rounded-lg border px-2.5 py-2 text-xs font-semibold ${trafficCondition.className}`}
              >
                <span>{trafficCondition.label}</span>
                <span className="font-medium opacity-80">
                  {routeDetails?.source === "google" ? "Google live traffic" : "Estimated route"}
                </span>
              </div>
            </div>

            {/* Meta */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              <div className="bg-bg rounded-lg px-2.5 py-2 border border-line-2">
                <p className="text-xs text-ink-4">Pickup time</p>
                <p className="text-xs font-semibold text-ink flex items-center gap-1">
                  <Clock size={10} className="text-ink-4" />
                  {selected.requestedPickup || formatWallClock(selected.scheduledTime)}
                </p>
              </div>
              <div className="bg-bg rounded-lg px-2.5 py-2 border border-line-2">
                <p className="text-xs text-ink-4">Total</p>
                <p className="text-xs font-semibold text-ink">
                  {money(
                    fareTotal(
                      selected.fundingSourceCharge ?? selected.cost,
                      selected.passengerCopay ?? selected.copay,
                    ),
                  )}
                </p>
                <p className="text-xs text-ink-4 truncate">
                  Payer {money(Number(selected.fundingSourceCharge ?? selected.cost) || 0)} + copay{" "}
                  {money(Number(selected.passengerCopay ?? selected.copay) || 0)}
                </p>
              </div>
              <div className="col-span-2 bg-bg rounded-lg px-2.5 py-2 border border-line-2">
                <p className="text-xs text-ink-4">Reason</p>
                <p className="text-xs font-semibold text-ink truncate">{selected.reason || "—"}</p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-line-2">
              <TripStatusBadge status={selected.status} className="text-xs" />
              {onShowRow && (
                <button
                  type="button"
                  onClick={() => onShowRow(selected.id)}
                  className="text-xs font-semibold text-primary hover:underline"
                >
                  Show in list
                </button>
              )}
              {onOpenDetails && (
                <button
                  onClick={() => onOpenDetails(selected.id)}
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
                >
                  Open full details <ExternalLink size={12} />
                </button>
              )}
            </div>
          </div>
        ) : (
          <div className="h-full flex flex-col items-center justify-center text-center p-8">
            <div className="w-12 h-12 rounded-2xl bg-bg border border-line-2 flex items-center justify-center mb-3">
              <MousePointerClick size={20} className="text-ink-4" />
            </div>
            <p className="text-sm font-semibold text-ink">No trip selected</p>
            <p className="text-xs text-ink-4 mt-1 max-w-[220px]">
              Click any trip in the table to locate its vehicle on the map and see its details here.
            </p>
          </div>
        )}
      </Card>
    </div>
  );
};
