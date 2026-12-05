import React, { useEffect, useRef } from "react";
import { ExternalLink } from "lucide-react";
import type { IDriverTrackPoint } from "@/redux/api/driverTrackingApi";
import {
  formatLatLng,
  formatMph,
  formatPointTime,
  googleMapsPointUrl,
  speedTone,
} from "../utils/trackHelpers";

interface TrackPointsListProps {
  points: IDriverTrackPoint[];
  selectedIndex: number | null;
  onSelectPoint: (index: number) => void;
}

/** Scrollable per-minute list; the selected row scrolls into view when picked on the map. */
export const TrackPointsList: React.FC<TrackPointsListProps> = ({
  points,
  selectedIndex,
  onSelectPoint,
}) => {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (selectedIndex == null || !listRef.current) return;
    const row = listRef.current.querySelector<HTMLElement>(`[data-index="${selectedIndex}"]`);
    row?.scrollIntoView({ block: "nearest" });
  }, [selectedIndex]);

  if (points.length === 0) {
    return (
      <div className="h-full flex items-center justify-center p-6 text-center">
        <p className="text-xs text-ink-4">No points to list for this window.</p>
      </div>
    );
  }

  const lastIndex = points.length - 1;

  return (
    <div ref={listRef} className="h-full overflow-y-auto custom-scrollbar">
      <div className="sticky top-0 z-[1] grid grid-cols-[72px_80px_1fr] gap-2 px-4 py-2 bg-bg border-b border-line-2">
        <span className="type-th">Time</span>
        <span className="type-th">Speed</span>
        <span className="type-th">Location</span>
      </div>
      <ul className="divide-y divide-line-2">
        {points.map((p, i) => {
          const isSelected = i === selectedIndex;
          return (
            <li key={`${p.t}-${i}`} data-index={i}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => onSelectPoint(i)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onSelectPoint(i);
                  }
                }}
                className={`grid grid-cols-[72px_80px_1fr] gap-2 items-center px-4 py-2 cursor-pointer transition-colors ${
                  isSelected ? "bg-primary-tint" : "hover:bg-bg"
                }`}
              >
                <span
                  className={`text-xs tabular-nums ${isSelected ? "font-semibold text-primary" : "font-medium text-ink"}`}
                >
                  {formatPointTime(p.t)}
                  {i === 0 ? <span className="block text-xs text-accent">Start</span> : null}
                  {i === lastIndex && lastIndex > 0 ? (
                    <span className="block text-xs text-urgent">End</span>
                  ) : null}
                </span>
                <span
                  className={`justify-self-start text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded border ${speedTone(p.speedMph)}`}
                >
                  {formatMph(p.speedMph, 0)}
                </span>
                <span className="flex items-center gap-1.5 min-w-0">
                  <span className="text-xs text-ink-3 tabular-nums truncate">
                    {formatLatLng(p.lat, p.lng)}
                  </span>
                  <a
                    href={googleMapsPointUrl(p.lat, p.lng)}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => e.stopPropagation()}
                    title="Open in Google Maps"
                    className="shrink-0 text-ink-4 hover:text-primary"
                  >
                    <ExternalLink size={12} />
                  </a>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
