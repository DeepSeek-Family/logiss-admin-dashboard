import type { IBookingSeriesTrip } from "@/redux/api/bookingApi";
import { formatUsDate, money } from "@/utils/helpers";

/** The trips an action on a round trip / recurring booking will change. */
export const SeriesTripList = ({
  trips,
  showFee = false,
}: {
  trips: IBookingSeriesTrip[];
  showFee?: boolean;
}) => (
  <ul className="max-h-40 divide-y divide-line-2 overflow-y-auto rounded-xl border border-line-2">
    {trips.map((t) => (
      <li key={t.id} className="flex items-center gap-3 px-3 py-1.5 text-xs text-ink">
        <span className="w-20 shrink-0 tabular-nums">{formatUsDate(t.serviceDate)}</span>
        <span className="w-20 shrink-0 tabular-nums">{t.pickupTime || "—"}</span>
        <span className="w-16 shrink-0 capitalize text-ink-3">{t.legRole ?? "one-way"}</span>
        <span className="min-w-0 flex-1 truncate text-ink-4">{t.tripNumber}</span>
        {showFee && <span className="shrink-0 tabular-nums">{money(t.cancelFee.totalPrice)}</span>}
      </li>
    ))}
  </ul>
);
