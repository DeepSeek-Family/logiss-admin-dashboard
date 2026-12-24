import type { ActiveDutySession, IDriverDutyLog } from "@/redux/api/driversApi";
import { businessTodayDate, formatLocalDateKey } from "@/features/tripHistory/utils/dateTime";
import { formatTime, formatUsDate } from "@/utils/helpers";

export const defaultDutyLogRange = (): { from: string; to: string } => {
  // The business day, not the browser's or UTC's.
  const to = businessTodayDate();
  const from = businessTodayDate();
  from.setDate(from.getDate() - 30);
  return { from: formatLocalDateKey(from), to: formatLocalDateKey(to) };
};

export const formatDutyDate = (isoDate?: string): string => {
  if (!isoDate) return "—";
  const d = new Date(`${isoDate}T12:00:00`);
  if (Number.isNaN(d.getTime())) return isoDate;
  return `${d.toLocaleDateString("en-US", { weekday: "short" })} ${formatUsDate(isoDate)}`;
};

export const formatDutyTime = (iso?: string | null): string => {
  if (!iso) return "—";
  return formatTime(iso) || "—";
};

/** A duty session this long means the driver did not tap Off Duty, not that they drove. */
const LONG_DUTY_MS = 16 * 3_600_000;
export const LONG_DUTY_NOTE = "Over 16 hours: Off Duty was probably not tapped";
export const isLongDuty = (ms?: number | null): boolean => Number(ms) > LONG_DUTY_MS;

export const mapDutyLogRow = (log: IDriverDutyLog) => ({
  id: log._id,
  date: log.date,
  dateLabel: formatDutyDate(log.date),
  isOnDuty: Boolean(log.isOnDuty),
  firstStart: log.firstStartTime,
  lastEnd: log.lastEndTime,
  totalFormatted: log.totalDuration?.formatted || "—",
  /** One single session, so several normal shifts are never flagged. */
  tooLong: (log.sessions ?? []).some((s) => isLongDuty(s.duration?.totalMs)),
});

export type MappedDutyLog = ReturnType<typeof mapDutyLogRow>;

export const formatDurationMs = (ms?: number): string => {
  if (ms == null || Number.isNaN(ms) || ms < 0) return "0m";
  const totalMinutes = Math.floor(ms / 60000);
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = totalMinutes % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  if (hours <= 0) return `${minutes}m`;
  return `${hours}h ${minutes}m`;
};

export const openSessionStart = (sessions?: ActiveDutySession[]): string | null => {
  if (!sessions?.length) return null;
  for (let i = sessions.length - 1; i >= 0; i -= 1) {
    if (sessions[i].endTime === null) return sessions[i].startTime;
  }
  return null;
};

/**
 * How long an on-duty driver has been on duty (QA 12/22 round 5 #9): time since
 * the open session started, across days. `totalDurationMs` only adds a session
 * once it ends, so it read "0m" for a session open since 12/19.
 */
export const activeDutyDurationMs = (
  duty: { sessions?: ActiveDutySession[]; totalDurationMs?: number },
  now: number = Date.now(),
): number => {
  const start = openSessionStart(duty.sessions);
  const startMs = start ? new Date(start).getTime() : NaN;
  if (Number.isNaN(startMs)) return Math.max(0, Number(duty.totalDurationMs) || 0);
  return Math.max(0, now - startMs);
};
