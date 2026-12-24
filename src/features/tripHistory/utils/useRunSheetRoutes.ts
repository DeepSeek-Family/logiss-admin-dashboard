import { useEffect, useMemo, useState } from "react";
import { extractBookingStopsCoords, parseLatLng } from "@/features/bookings/utils/helpers";
import {
  getDrivingRouteDetails,
  metersToMiles,
  type LatLngPoint,
} from "@/utils/googleDrivingRoute";
import type { TripHistoryRecord } from "../types";
import type { RunSheetLeg, RunSheetRoutes } from "./runSheet";

const EMPTY: RunSheetRoutes = { trips: {}, empty: {} };

type Job = { key: "pullOut" | "pullIn" | "trips" | "empty"; id: string; points: LatLngPoint[] };

const jobsOf = (trips: TripHistoryRecord[], depot: LatLngPoint | null): Job[] => {
  const jobs: Job[] = [];
  const add = (key: Job["key"], id: string, points: (LatLngPoint | null)[]) => {
    const known = points.filter((p): p is LatLngPoint => Boolean(p));
    if (known.length === points.length && known.length > 1) jobs.push({ key, id, points: known });
  };
  const from = (t: any) => parseLatLng(t.pickupLocationRaw);
  const to = (t: any) => parseLatLng(t.dropOffLocationRaw);
  trips.forEach((t, i) => {
    add("trips", t.id, [from(t), ...extractBookingStopsCoords(t), to(t)]);
    if (i > 0) add("empty", t.id, [to(trips[i - 1]), from(t)]);
  });
  if (depot && trips.length) {
    add("pullOut", "", [depot, from(trips[0])]);
    add("pullIn", "", [to(trips[trips.length - 1]), depot]);
  }
  return jobs;
};

/** Road time and miles for a driver's day, asked one by one (answers are cached). */
export const useRunSheetRoutes = (trips: TripHistoryRecord[], depot: LatLngPoint | null) => {
  const [routes, setRoutes] = useState<RunSheetRoutes>(EMPTY);
  const [loading, setLoading] = useState(false);
  // A string, so a refetched list with the same places asks nothing again.
  const plan = useMemo(() => JSON.stringify(jobsOf(trips, depot)), [trips, depot]);

  useEffect(() => {
    let stopped = false;
    const run = async () => {
      setRoutes(EMPTY);
      setLoading(true);
      const google = ((window as any).google?.maps ? (window as any).google : { maps: {} }) as any;
      for (const job of JSON.parse(plan) as Job[]) {
        const details = await getDrivingRouteDetails(google, job.points).catch(() => null);
        if (stopped) return;
        const leg: RunSheetLeg = {
          minutes: details?.durationSeconds != null ? details.durationSeconds / 60 : null,
          miles: details?.distanceMeters != null ? metersToMiles(details.distanceMeters) : null,
        };
        setRoutes((prev) =>
          job.key === "trips" || job.key === "empty"
            ? { ...prev, [job.key]: { ...prev[job.key], [job.id]: leg } }
            : { ...prev, [job.key]: leg },
        );
      }
      setLoading(false);
    };
    void run();
    return () => {
      stopped = true;
    };
  }, [plan]);

  return { routes, loading };
};
