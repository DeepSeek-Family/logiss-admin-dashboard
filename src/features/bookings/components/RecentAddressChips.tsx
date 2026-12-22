import { History } from "lucide-react";
import type { IRecentAddress } from "@/redux/api/bookingApi";
import { recentChoices, recentToFormCoords } from "../utils/recentAddresses";
import { sharedPointRows } from "../utils/addressChoice";

interface RecentAddressChipsProps {
  rows?: IRecentAddress[];
  /** Text in the field now (that address is not offered again). */
  current: string;
  /**
   * coords is null when the saved point is shared with a different address
   * (one of them is wrong): the form looks the text up again instead.
   */
  onPick: (address: string, coords: [number, number] | null) => void;
  /** At most this many chips. */
  max?: number;
}

/** The passenger's recent addresses under an address field: one click fills it. */
export const RecentAddressChips = ({ rows, current, onPick, max = 4 }: RecentAddressChipsProps) => {
  const choices = recentChoices(rows, current).slice(0, max);
  if (!choices.length) return null;
  // Checked over every row (the one in the field too), not only the chips shown.
  const all = rows ?? [];
  const shared = sharedPointRows(all);
  const untrusted = new Set(all.filter((_, i) => shared.has(i)));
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
            if (!coords) return;
            onPick(row.address, untrusted.has(row) ? null : coords);
          }}
          className="max-w-[220px] truncate rounded-full border border-line-2 bg-white px-2.5 py-0.5 text-xs font-medium text-ink-2 hover:border-primary/40 hover:text-primary transition-colors"
        >
          {row.address}
        </button>
      ))}
    </div>
  );
};
