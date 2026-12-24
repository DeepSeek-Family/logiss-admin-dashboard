import React, { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Route as RouteIcon } from "lucide-react";
import { loadGoogleMapsScript } from "@/shared/components/ui";
import {
  getDrivingRouteAlternatives,
  metersToMiles,
  type DrivingRouteOption,
  type LatLngPoint,
} from "@/utils/googleDrivingRoute";
import { routePointsKey, type RouteSelectionState } from "../utils/addressChoice";
import {
  legendFitPadding,
  tripPinMarkerOptions,
  type TripPinKind,
} from "@/shared/map/tripMarkers";
import { MapLegend } from "@/shared/map/MapLegend";
import { pinAddress } from "../utils/recentAddresses";

type Leg = "outbound" | "return";

/**
 * What the booking form needs from the map: miles per leg, and whether they are settled.
 * outboundMinutes (QA 2026-12-19): drive minutes of the picked outbound route.
 * pointsKey (QA 2026-12-22 Bug 2): the points it was measured for, so the form
 * never prices a new drop-off with the previous drop-off's route.
 */
export type RouteSelection = RouteSelectionState;

interface RouteSelectMapProps {
  pickup: LatLngPoint | null;
  dropoff: LatLngPoint | null;
  stop?: LatLngPoint | null;
  /** Address text of each point, for the pin's hover text ("Pickup: 12 Main St"). */
  pickupAddress?: string;
  dropoffAddress?: string;
  stopAddress?: string;
  roundTrip: boolean;
  onChange: (selection: RouteSelection) => void;
}

const SELECTED_COLOR = "#2969CD";
const OTHER_COLOR = "#9AA4B2";

const formatMiles = (meters: number) => `${metersToMiles(meters).toFixed(2)} mi`;

/** Whole minutes as the route card shows them (also sent for the pickup suggestion). */
export const routeMinutes = (seconds: number | null | undefined) =>
  seconds == null || !Number.isFinite(seconds) ? null : Math.max(1, Math.round(seconds / 60));

const formatDuration = (seconds: number | null) => {
  if (seconds == null) return "";
  const minutes = routeMinutes(seconds) ?? 1;
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} hr ${rest} min` : `${hours} hr`;
};

/** Miles sent to the server: 2 decimals, matching what the list shows. */
const milesOf = (option?: DrivingRouteOption) =>
  option ? Number(metersToMiles(option.distanceMeters).toFixed(2)) : null;

/**
 * Booking-form map: draws the driving routes between pickup (and stop) and
 * drop-off, shortest selected first. The dispatcher may pick another route;
 * the picked route's miles are what the trip is priced and billed on.
 */
export const RouteSelectMap: React.FC<RouteSelectMapProps> = ({
  pickup,
  dropoff,
  stop,
  pickupAddress,
  dropoffAddress,
  stopAddress,
  roundTrip,
  onChange,
}) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstanceRef = useRef<any>(null);
  const overlaysRef = useRef<any[]>([]);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const [scriptReady, setScriptReady] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [routes, setRoutes] = useState<Record<Leg, DrivingRouteOption[]>>({
    outbound: [],
    return: [],
  });
  /** Points the routes above were measured for (see RouteSelection.pointsKey). */
  const [routesKey, setRoutesKey] = useState("");
  const [picked, setPicked] = useState<Record<Leg, number>>({ outbound: 0, return: 0 });
  const [activeLeg, setActiveLeg] = useState<Leg>("outbound");

  const legPoints = useMemo<Record<Leg, LatLngPoint[]>>(() => {
    if (!pickup || !dropoff) return { outbound: [], return: [] };
    return {
      outbound: stop ? [pickup, stop, dropoff] : [pickup, dropoff],
      // Same as the server: the return leg runs drop-off → pickup, no stop.
      return: [dropoff, pickup],
    };
  }, [pickup, dropoff, stop]);

  const routeKey = routePointsKey(pickup, stop, dropoff);
  const hasPoints = Boolean(pickup && dropoff);

  useEffect(() => {
    let active = true;
    loadGoogleMapsScript()
      .then(() => {
        if (!active) return;
        if ((window as any).google?.maps) setScriptReady(true);
        else setLoadFailed(true);
      })
      .catch(() => active && setLoadFailed(true));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!scriptReady || !hasPoints || !mapRef.current || mapInstanceRef.current) return;
    const google = (window as any).google;
    mapInstanceRef.current = new google.maps.Map(mapRef.current, {
      zoom: 11,
      center: pickup,
      mapTypeControl: false,
      streetViewControl: false,
      fullscreenControl: true,
    });
  }, [scriptReady, hasPoints, pickup]);

  // Fetch routes for both legs whenever the trip's points change.
  useEffect(() => {
    if (!hasPoints) {
      // The map's div unmounts with no points; build a new map next time.
      mapInstanceRef.current = null;
      overlaysRef.current = [];
      setLoading(false);
      setRoutes({ outbound: [], return: [] });
      setRoutesKey(routeKey);
      onChangeRef.current({ status: "idle", outbound: null, return: null, pointsKey: routeKey });
      return;
    }
    if (!scriptReady) {
      if (loadFailed) {
        onChangeRef.current({ status: "unavailable", outbound: null, return: null, pointsKey: routeKey });
      }
      return;
    }
    let active = true;
    const google = (window as any).google;
    setLoading(true);
    setActiveLeg("outbound");
    onChangeRef.current({ status: "loading", outbound: null, return: null, pointsKey: routeKey });
    // Addresses are re-geocoded while typing; wait for the points to settle
    // so every keystroke is not a Routes request.
    const timer = window.setTimeout(() => {
      Promise.all([
        getDrivingRouteAlternatives(google, legPoints.outbound),
        getDrivingRouteAlternatives(google, legPoints.return),
      ])
        .then(([outbound, ret]) => {
          if (!active) return;
          setRoutes({ outbound, return: ret });
          setRoutesKey(routeKey);
          setPicked({ outbound: 0, return: 0 });
        })
        .catch(() => {
          if (!active) return;
          setRoutes({ outbound: [], return: [] });
          setRoutesKey(routeKey);
        })
        .finally(() => active && setLoading(false));
    }, 600);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // routeKey stands for legPoints.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeKey, scriptReady, loadFailed, hasPoints]);

  // Tell the form which miles are selected.
  useEffect(() => {
    if (!hasPoints || loading || !scriptReady) return;
    const outbound = milesOf(routes.outbound[picked.outbound]);
    const ret = roundTrip ? milesOf(routes.return[picked.return]) : null;
    const missing = outbound == null || (roundTrip && ret == null);
    onChangeRef.current({
      status: missing ? "unavailable" : "ready",
      outbound,
      return: ret,
      outboundMinutes: routeMinutes(routes.outbound[picked.outbound]?.durationSeconds),
      pointsKey: routesKey,
    });
  }, [routes, routesKey, picked, roundTrip, loading, hasPoints, scriptReady]);

  // Draw the active leg: other routes grey underneath, the picked one on top.
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !scriptReady) return;
    const google = (window as any).google;
    overlaysRef.current.forEach((o) => o.setMap(null));
    overlaysRef.current = [];

    const leg: Leg = roundTrip ? activeLeg : "outbound";
    // The previous drop-off's routes are not drawn for the new points.
    const options = routesKey === routeKey ? routes[leg] : [];
    const bounds = new google.maps.LatLngBounds();

    options.forEach((option, index) => {
      const isPicked = index === picked[leg];
      const line = new google.maps.Polyline({
        path: option.path,
        map,
        strokeColor: isPicked ? SELECTED_COLOR : OTHER_COLOR,
        strokeOpacity: isPicked ? 0.95 : 0.7,
        strokeWeight: isPicked ? 6 : 5,
        zIndex: isPicked ? 2 : 1,
        clickable: true,
      });
      line.addListener("click", () => setPicked((prev) => ({ ...prev, [leg]: index })));
      overlaysRef.current.push(line);
      option.path.forEach((p) => bounds.extend(p));
    });

    const pin = (position: LatLngPoint, kind: TripPinKind, address?: string) => {
      const m = new google.maps.Marker({
        ...tripPinMarkerOptions(google, kind, { position, address: pinAddress(address) }),
        map,
      });
      overlaysRef.current.push(m);
      bounds.extend(position);
    };
    // The return leg starts at the outbound drop-off and ends at its pickup.
    const isReturn = leg === "return";
    if (pickup) pin(pickup, isReturn ? "dropoff" : "pickup", pickupAddress);
    if (stop && leg === "outbound") pin(stop, "stop", stopAddress);
    if (dropoff) pin(dropoff, isReturn ? "pickup" : "dropoff", dropoffAddress);

    // Room at the top so no pin sits under the legend (QA round 3, R3-6).
    if (!bounds.isEmpty()) map.fitBounds(bounds, legendFitPadding(40));
  }, [
    routes,
    routesKey,
    routeKey,
    picked,
    activeLeg,
    roundTrip,
    pickup,
    dropoff,
    stop,
    pickupAddress,
    dropoffAddress,
    stopAddress,
    scriptReady,
  ]);

  if (!hasPoints) return null;

  const leg: Leg = roundTrip ? activeLeg : "outbound";
  const options = routes[leg];

  return (
    <div className="rounded-xl border border-line-2 overflow-hidden bg-white">
      <div className="flex items-center justify-between px-3 py-2 border-b border-line-2">
        <div className="flex items-center gap-2 text-xs font-medium text-ink">
          <RouteIcon size={14} className="text-primary" />
          Driving route
        </div>
        {roundTrip && (
          <div className="flex bg-bg rounded-md p-0.5">
            {(["outbound", "return"] as Leg[]).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setActiveLeg(l)}
                className={`px-2.5 py-1 text-[11px] font-medium rounded ${
                  activeLeg === l ? "bg-primary text-white" : "text-ink-4"
                }`}
              >
                {l === "outbound" ? "Outbound" : "Return"}
              </button>
            ))}
          </div>
        )}
      </div>

      {loadFailed ? (
        <p className="p-3 text-xs text-ink-4">
          Map could not load. The server will measure the trip miles itself.
        </p>
      ) : (
        <div className="relative">
          <div ref={mapRef} className="w-full h-64 bg-bg" />
          <MapLegend
            shown={{
              pickup: !!pickup,
              stop: !!stop && leg === "outbound",
              dropoff: !!dropoff,
            }}
          />
        </div>
      )}

      <div className="p-2 space-y-1">
        {loading && (
          <div className="flex items-center gap-2 p-2 text-xs text-ink-4">
            <Loader2 size={14} className="animate-spin" /> Finding routes…
          </div>
        )}
        {!loading && !loadFailed && options.length === 0 && (
          <p className="p-2 text-xs text-ink-4">
            No driving route found. The server will measure the trip miles itself.
          </p>
        )}
        {!loading &&
          options.map((option, index) => {
            const isPicked = index === picked[leg];
            return (
              <button
                key={`${leg}-${index}`}
                type="button"
                onClick={() => setPicked((prev) => ({ ...prev, [leg]: index }))}
                className={`w-full flex items-center justify-between gap-3 px-3 py-2 rounded-lg border text-left text-xs transition-colors ${
                  isPicked
                    ? "border-primary bg-primary/5"
                    : "border-transparent hover:bg-bg"
                }`}
              >
                <span className="flex items-center gap-2 min-w-0">
                  <span
                    className={`w-3 h-3 rounded-full border-2 shrink-0 ${
                      isPicked ? "border-primary bg-primary" : "border-line-2"
                    }`}
                  />
                  <span className="truncate text-ink">via {option.description}</span>
                  {index === 0 && (
                    <span className="shrink-0 px-1.5 py-0.5 rounded bg-accent-light text-accent text-[10px] font-semibold">
                      Shortest
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-ink-4">
                  <span className="font-semibold text-ink">{formatMiles(option.distanceMeters)}</span>
                  {option.durationSeconds != null && ` · ${formatDuration(option.durationSeconds)}`}
                </span>
              </button>
            );
          })}
        {!loading && options.length > 0 && (
          <p className="px-3 pt-1 text-[11px] text-ink-4">
            The selected route's miles are used for the price and saved on the booking.
          </p>
        )}
      </div>
    </div>
  );
};
