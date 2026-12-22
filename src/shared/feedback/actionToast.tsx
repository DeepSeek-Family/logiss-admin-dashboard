import toast from "react-hot-toast";

/**
 * One user action → at most one toast (rule from 2026-12-22).
 *
 * Warnings are never shown as a separate toast: they are extra lines inside
 * the same toast. The toast id is the action key, so calling this again for
 * the same action (e.g. the server answer after a client-side check) replaces
 * the toast instead of stacking a second one.
 *
 *   actionToast({ key: `assign:${tripId}`, ok: true,
 *                 title: "Driver assigned to #LOGISS-30D8E3",
 *                 warnings: ["Hasib Rahmani is off duty"] });
 */
export type ActionToastInput = {
  /** Stable id of the action, e.g. `assign:<tripId>` or `cancel:<tripId>`. */
  key: string;
  ok: boolean;
  /** First line. On failure, the error sentence. */
  title: string;
  /** Plain sentences, shown as "⚠ …" lines under the title. */
  warnings?: readonly (string | null | undefined | false)[];
  /** Milliseconds; default 4000, 7000 when there are warnings or an error. */
  duration?: number;
};

export const actionToast = ({ key, ok, title, warnings, duration }: ActionToastInput) => {
  const lines = Array.from(
    new Set((warnings ?? []).filter((w): w is string => typeof w === "string" && w.trim() !== "")),
  );
  const id = `action-${key}`;
  const body =
    lines.length === 0 ? (
      title
    ) : (
      <div className="flex flex-col gap-1">
        <span>{title}</span>
        {lines.map((w) => (
          <span key={w} className="text-xs font-medium text-amber-700">
            ⚠ {w}
          </span>
        ))}
      </div>
    );
  const ms = duration ?? (!ok || lines.length ? 7000 : 4000);
  if (!ok) return toast.error(body, { id, duration: ms });
  if (lines.length) return toast(body, { id, duration: ms, icon: "⚠️" });
  return toast.success(body, { id, duration: ms });
};

/** Pull `warnings: string[]` out of an API response (any shape), if present. */
export const responseWarnings = (res: unknown): string[] => {
  const w = (res as { warnings?: unknown } | null | undefined)?.warnings;
  return Array.isArray(w) ? w.filter((x): x is string => typeof x === "string") : [];
};
