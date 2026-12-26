import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gauge,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Timer,
  Users,
} from "lucide-react";
import {
  Button,
  Card,
  EntitySearchSelect,
  StatCard,
  UsDateInput,
  type EntitySearchSelectItem,
} from "@/shared/components/ui";
import { useGetDriverDutyLogsQuery, useGetDriversQuery } from "@/redux/api/driversApi";
import { useGetDriverTrackQuery } from "@/redux/api/driverTrackingApi";
import { mapApiDriver } from "@/features/drivers/utils/helpers";
import { formatDurationMs } from "@/features/drivers/utils/dutyLogHelpers";
import { apiErrorMessage } from "@/features/bookings/utils/helpers";
import { BUSINESS_TIME_LABEL } from "@/features/bookings/utils/businessTime";
import { DriverTrackMap } from "./components/DriverTrackMap";
import { TrackPointsList } from "./components/TrackPointsList";
import {
  WHOLE_DAY,
  dutySpanWindow,
  formatHhmm,
  formatMiles,
  formatMph,
  formatPointTime,
  sameWindow,
  sessionsForDay,
  shiftYmd,
  toLocalYmd,
  windowToRange,
  type TimeWindow,
} from "./utils/trackHelpers";

const DRIVER_SEARCH_LIMIT = 50;

const inputClass =
  "h-10 w-full min-w-0 px-3 text-sm font-medium text-ink border border-line-2 rounded-lg bg-white focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/10";

export default function DriverTrackingPage() {
  const today = toLocalYmd();

  // ── Driver picker ───────────────────────────────────────────
  const [driverSearch, setDriverSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedDriver, setSelectedDriver] = useState<EntitySearchSelectItem | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(driverSearch.trim()), 350);
    return () => clearTimeout(timer);
  }, [driverSearch]);

  const { data: driversResponse, isFetching: driversLoading } = useGetDriversQuery({
    page: 1,
    limit: DRIVER_SEARCH_LIMIT,
    searchTerm: debouncedSearch || undefined,
  });

  const driverItems = useMemo<EntitySearchSelectItem[]>(() => {
    const items = (driversResponse?.data || []).map(mapApiDriver).map((d) => ({
      id: d.id,
      title: d.name,
      subtitle: [d.phone || d.email, d.onDuty ? "On duty" : "Off duty"].filter(Boolean).join(" · "),
      initials: d.initials,
      imageUrl: d.image || undefined,
      online: d.onDuty,
    }));
    // Keep the chosen driver visible even when a new search no longer returns them.
    if (selectedDriver && !items.some((i) => i.id === selectedDriver.id)) {
      return [selectedDriver, ...items];
    }
    return items;
  }, [driversResponse, selectedDriver]);

  // ── Date + time window ──────────────────────────────────────
  const [date, setDate] = useState(today);
  /** Null = follow the default (duty span, else whole day). */
  const [manualWindow, setManualWindow] = useState<TimeWindow | null>(null);
  const [selectedPoint, setSelectedPoint] = useState<number | null>(null);
  /** Moment used as the end of an open duty session; bumped by Refresh. */
  const [now, setNow] = useState(() => new Date());

  const driverId = selectedDriver?.id ?? null;

  const changeDriver = (_id: string | null, item: EntitySearchSelectItem | null) => {
    setSelectedDriver(item);
    setManualWindow(null);
    setSelectedPoint(null);
  };

  const changeDate = (next: string) => {
    if (!next) return;
    setDate(next > today ? today : next);
    setManualWindow(null);
    setSelectedPoint(null);
  };

  const applyWindow = (next: TimeWindow) => {
    setManualWindow(next);
    setSelectedPoint(null);
  };

  // ── Duty sessions ───────────────────────────────────────────
  const {
    currentData: dutyResponse,
    isFetching: dutyLoading,
    isError: dutyIsError,
    error: dutyError,
    refetch: refetchDuty,
  } = useGetDriverDutyLogsQuery(
    // Logs are keyed by server calendar date; include neighbours so sessions that
    // cross midnight or a timezone boundary still show for the business-zone day.
    { driverId: driverId || "", from: shiftYmd(date, -1), to: shiftYmd(date, 1), limit: 10 },
    { skip: !driverId, refetchOnMountOrArgChange: true },
  );

  const sessions = useMemo(
    () => sessionsForDay(dutyResponse?.data || [], date, now),
    [dutyResponse, date, now],
  );
  const dutySpan = useMemo(() => dutySpanWindow(sessions), [sessions]);
  const timeWindow = manualWindow ?? dutySpan ?? WHOLE_DAY;

  // ── Track ───────────────────────────────────────────────────
  const range = useMemo(() => windowToRange(date, timeWindow), [date, timeWindow]);
  const trackArgs = useMemo(
    () =>
      driverId && range
        ? { driverId, from: range.from.toISOString(), to: range.to.toISOString() }
        : null,
    [driverId, range],
  );
  // Wait for duty sessions before the first request so the default window is the duty span.
  const waitingForDefault = !manualWindow && dutyLoading && !dutyResponse;

  const {
    currentData: track,
    isFetching: trackLoading,
    isError: trackIsError,
    error: trackError,
    refetch: refetchTrack,
  } = useGetDriverTrackQuery(trackArgs ?? { driverId: "", from: "", to: "" }, {
    skip: !trackArgs || waitingForDefault,
    refetchOnMountOrArgChange: true,
  });

  const currentTrack = trackArgs && !trackIsError ? track : undefined;
  const points = useMemo(() => currentTrack?.points ?? [], [currentTrack]);
  const summary = currentTrack?.summary;

  const handleSelectPoint = useCallback((index: number | null) => setSelectedPoint(index), []);

  const refresh = () => {
    setNow(new Date());
    if (!driverId) return;
    void refetchDuty();
    if (trackArgs) void refetchTrack();
  };

  const windowInvalid = !range;
  const trackBusy = trackLoading || waitingForDefault;
  const emptyMessage = !driverId
    ? "Select a driver to see their track"
    : windowInvalid
      ? "End time must be after start time"
      : trackIsError
        ? "Could not load location data"
        : !trackBusy && currentTrack && points.length === 0
          ? "No location data for this window"
          : null;

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="type-page-title">Driver Tracking</h1>
          <p className="mt-1 text-sm text-ink-3">
            Review a driver's duty sessions and GPS track for any day. Days and times are{" "}
            {BUSINESS_TIME_LABEL}.
          </p>
        </div>
        <Button
          variant="outline"
          size="md"
          className="h-10 rounded-lg px-4 text-sm"
          onClick={refresh}
          disabled={!driverId || trackLoading || dutyLoading}
        >
          <RefreshCw size={16} className={trackLoading || dutyLoading ? "animate-spin" : ""} />
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <Card className="p-4 !overflow-visible">
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)_minmax(0,1fr)] gap-4 items-end">
          <EntitySearchSelect
            label="Driver"
            items={driverItems}
            valueId={driverId}
            onChange={changeDriver}
            placeholder="Select a driver…"
            searchPlaceholder="Search drivers by name, phone or email…"
            triggerIcon={Users}
            loading={driversLoading}
            searchValue={driverSearch}
            onSearchValueChange={setDriverSearch}
            emptyListText="No drivers found"
          />

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-3">Date</p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Previous day"
                onClick={() => changeDate(shiftYmd(date, -1))}
                className="h-10 w-10 shrink-0 rounded-lg border border-line-2 bg-white flex items-center justify-center text-ink-3 hover:bg-bg"
              >
                <ChevronLeft size={16} />
              </button>
              <div className="min-w-0 flex-1">
                <UsDateInput
                  value={date}
                  max={today}
                  onChange={(v) => changeDate(v)}
                  className={`${inputClass} pr-9`}
                />
              </div>
              <button
                type="button"
                title="Next day"
                disabled={date >= today}
                onClick={() => changeDate(shiftYmd(date, 1))}
                className="h-10 w-10 shrink-0 rounded-lg border border-line-2 bg-white flex items-center justify-center text-ink-3 hover:bg-bg disabled:opacity-40 disabled:pointer-events-none"
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-semibold text-ink-3">Time window</p>
            <div className="flex items-center gap-1.5">
              <input
                type="time"
                aria-label="From time"
                value={timeWindow.start}
                onChange={(e) =>
                  e.target.value && applyWindow({ ...timeWindow, start: e.target.value })
                }
                className={inputClass}
              />
              <span className="text-xs text-ink-4">to</span>
              <input
                type="time"
                aria-label="To time"
                value={timeWindow.end}
                onChange={(e) =>
                  e.target.value && applyWindow({ ...timeWindow, end: e.target.value })
                }
                className={inputClass}
              />
            </div>
          </div>
        </div>
        {windowInvalid ? (
          <p className="mt-2 text-xs font-medium text-urgent">End time must be after start time.</p>
        ) : null}
      </Card>

      {/* Duty sessions */}
      <Card className="p-4">
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2">
            <Clock size={15} className="text-primary" />
            <h2 className="type-panel-title">Duty sessions</h2>
          </div>
          {dutyLoading ? (
            <span className="inline-flex items-center gap-1 text-xs text-ink-4">
              <Loader2 size={12} className="animate-spin" /> Loading
            </span>
          ) : null}
        </div>

        {!driverId ? (
          <p className="text-xs text-ink-4">Select a driver to see their duty sessions.</p>
        ) : dutyIsError ? (
          <p className="flex items-center gap-1.5 text-xs text-urgent">
            <AlertTriangle size={13} />
            {apiErrorMessage(dutyError, "Could not load duty sessions")}
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            <WindowChip
              active={sameWindow(timeWindow, WHOLE_DAY)}
              onClick={() => applyWindow(WHOLE_DAY)}
              title="Whole day"
              sub={`${formatHhmm(WHOLE_DAY.start)} – ${formatHhmm(WHOLE_DAY.end)}`}
            />
            {dutySpan && sessions.length > 1 ? (
              <WindowChip
                active={sameWindow(timeWindow, dutySpan)}
                onClick={() => applyWindow(dutySpan)}
                title="Duty span"
                sub={`${formatHhmm(dutySpan.start)} – ${formatHhmm(dutySpan.end)}`}
              />
            ) : null}
            {sessions.map((s, i) => (
              <WindowChip
                key={s.key}
                active={sameWindow(timeWindow, s.window)}
                onClick={() => applyWindow(s.window)}
                title={`Session ${i + 1} · ${formatDurationMs(s.durationMs)}`}
                sub={`${s.startedOn ? `${s.startedOn}, ` : ""}${formatPointTime(s.startTime)} – ${s.open ? "now" : formatPointTime(s.endTime)}`}
                live={s.open}
              />
            ))}
            {!dutyLoading && sessions.length === 0 ? (
              <p className="self-center text-xs text-ink-4">No duty sessions on this day.</p>
            ) : null}
          </div>
        )}
        {sessions
          .filter((s) => s.stale)
          .map((s) => (
            <p
              key={s.key}
              className="mt-3 flex items-start gap-1.5 text-xs font-medium text-warning-dark"
            >
              <AlertTriangle size={13} className="mt-0.5 shrink-0" />
              On duty for {formatDurationMs(s.durationMs)} without signing off
              {s.startedOn ? `, since ${s.startedOn}` : ""}. The driver may have forgotten to go off
              duty.
            </p>
          ))}
        {summary?.lastAt ? (
          <p className="mt-3 text-xs text-ink-3">
            Last GPS point in this window: {formatPointTime(summary.lastAt)}. This is where the
            phone last reported, not when the driver signed off.
          </p>
        ) : null}
      </Card>

      {/* Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Distance"
          value={summary ? formatMiles(summary.distanceMiles) : "—"}
          icon={Route}
          accent="primary"
        />
        <StatCard
          label="Max speed"
          value={summary ? formatMph(summary.maxSpeedMph) : "—"}
          icon={Gauge}
          accent="warning"
        />
        <StatCard
          label="Avg moving speed"
          value={summary ? formatMph(summary.avgMovingSpeedMph) : "—"}
          icon={Timer}
          accent="accent"
        />
        <StatCard
          label="Points"
          value={summary ? summary.pointCount : "—"}
          icon={MapPin}
          accent="primary"
          sub={
            summary?.firstAt
              ? `${formatPointTime(summary.firstAt)} – ${formatPointTime(summary.lastAt)}`
              : undefined
          }
        />
      </div>

      {trackIsError ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-urgent/20 bg-urgent-light px-4 py-3">
          <p className="flex items-center gap-2 text-sm text-urgent-dark">
            <AlertTriangle size={16} />
            {apiErrorMessage(trackError, "Could not load location data")}
          </p>
          <Button variant="outline" size="sm" onClick={() => void refetchTrack()}>
            Retry
          </Button>
        </div>
      ) : null}

      {/* Map + points */}
      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-4">
        <Card className="p-0">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line-2">
            <div className="flex items-center gap-2">
              <Navigation size={14} className="text-primary" />
              <h3 className="text-sm font-semibold text-ink">
                {selectedDriver ? `${selectedDriver.title} · track` : "Track"}
              </h3>
            </div>
            <span className="text-xs font-medium text-ink-4">
              {formatHhmm(timeWindow.start)} – {formatHhmm(timeWindow.end)}
            </span>
          </div>
          <div className="h-[520px]">
            <DriverTrackMap
              points={points}
              selectedIndex={selectedPoint}
              onSelectPoint={handleSelectPoint}
              loading={Boolean(driverId) && trackBusy}
              emptyMessage={emptyMessage}
            />
          </div>
        </Card>

        <Card className="p-0 flex flex-col">
          <div className="flex items-center justify-between px-4 py-3 border-b border-line-2">
            <h3 className="text-sm font-semibold text-ink">Location points</h3>
            <span className="text-xs font-semibold text-ink-4 bg-bg px-2 py-0.5 rounded-full border border-line-2">
              {points.length}
            </span>
          </div>
          <div className="h-[520px]">
            {trackBusy && driverId ? (
              <div className="h-full flex items-center justify-center gap-2 text-xs text-ink-4">
                <Loader2 size={15} className="animate-spin text-primary" /> Loading points…
              </div>
            ) : (
              <TrackPointsList
                points={points}
                selectedIndex={selectedPoint}
                onSelectPoint={handleSelectPoint}
              />
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}

interface WindowChipProps {
  active: boolean;
  onClick: () => void;
  title: string;
  sub: string;
  live?: boolean;
}

const WindowChip = ({ active, onClick, title, sub, live = false }: WindowChipProps) => (
  <button
    type="button"
    onClick={onClick}
    className={`text-left rounded-lg border px-3 py-2 transition-colors ${
      active
        ? "border-primary bg-primary-tint"
        : "border-line-2 bg-white hover:border-line hover:bg-bg"
    }`}
  >
    <span className="flex items-center gap-1.5">
      <span className={`text-xs font-semibold ${active ? "text-primary" : "text-ink"}`}>
        {title}
      </span>
      {live ? (
        <span className="inline-flex items-center gap-1 text-xs font-semibold text-accent">
          <span className="w-1.5 h-1.5 rounded-full bg-accent pulse-dot" />
          On duty
        </span>
      ) : null}
    </span>
    <span className="block text-xs text-ink-4 tabular-nums">{sub}</span>
  </button>
);
