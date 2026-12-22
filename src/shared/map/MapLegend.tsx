import React from "react";
import { PIN_HEIGHT, PIN_PATH, PIN_WIDTH, legendItems, type LegendKind } from "./tripMarkers";

interface MapLegendProps {
  /** Which kinds this map shows; only those are listed. */
  shown: Partial<Record<LegendKind, boolean>>;
  /** Placement inside the map's `relative` box. Default: top-left (no Google controls there). */
  className?: string;
}

/** Small key in a map corner: ● Pickup ● Drop-off ● Stop ● Driver. */
export const MapLegend: React.FC<MapLegendProps> = ({ shown, className = "top-2 left-2" }) => {
  const items = legendItems(shown);
  if (items.length === 0) return null;
  return (
    <div
      className={`absolute z-[5] pointer-events-none flex flex-wrap items-center gap-x-2.5 gap-y-1 max-w-[calc(100%-4.5rem)] rounded-lg border border-line-2 bg-white/95 px-2 py-1 text-xs text-ink-2 shadow-sm ${className}`}
      aria-label="Map legend"
    >
      {items.map((item) => (
        <span key={item.kind} className="flex items-center gap-1 whitespace-nowrap">
          {item.shape === "pin" ? (
            <svg
              width="12"
              height="17"
              viewBox={`-1 -1 ${PIN_WIDTH + 2} ${PIN_HEIGHT + 2}`}
              aria-hidden
            >
              <path d={PIN_PATH} fill={item.color} stroke="#FFFFFF" strokeWidth="2" />
            </svg>
          ) : (
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <circle
                cx="6"
                cy="6"
                r="5"
                fill={item.color}
                stroke={item.ring ?? "#FFFFFF"}
                strokeWidth="1.5"
              />
            </svg>
          )}
          {item.glyph ? (
            <span>
              <span className="font-semibold">{item.glyph}</span> {item.label}
            </span>
          ) : (
            item.label
          )}
        </span>
      ))}
    </div>
  );
};
