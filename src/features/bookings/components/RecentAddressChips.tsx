import { History } from "lucide-react";
import type { IRecentAddress } from "@/redux/api/bookingApi";
import { recentChoices, recentToFormCoords } from "../utils/recentAddresses";

interface RecentAddressChipsProps {
  rows?: IRecentAddress[];
  /** Text in the field now (that address is not offered again). */
  current: string;
  onPick: (address: string, coords: [number, number]) => void;
  /** At most this many chips. */
  max?: number;
}

/** The passenger's recent addresses under an address field: one click fills it. */
export const RecentAddressChips = ({ rows, current, onPick, max = 4 }: RecentAddressChipsProps) => {
  const choices = recentChoices(rows, current).slice(0, max);
  if (!choices.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span className="flex items-center gap-1 text-xs text-ink-4">
        <History size={12} /> Recent
      </span>
      {choices.map((row) => (
        <button
          key={row._id ?? row.address}
          type="button"
          title={row.address}
          onClick={() => {
            const coords = recentToFormCoords(row.location);
            if (coords) onPick(row.address, coords);
          }}
          className="max-w-[220px] truncate rounded-full border border-line-2 bg-white px-2.5 py-0.5 text-xs font-medium text-ink-2 hover:border-primary/40 hover:text-primary transition-colors"
        >
          {row.address}
        </button>
      ))}
    </div>
  );
};
