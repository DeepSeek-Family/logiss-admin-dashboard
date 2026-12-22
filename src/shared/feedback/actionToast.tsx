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

/** Non-empty warning sentences, each once. */
export const warningLines = (warnings: ActionToastInput["warnings"]): string[] =>
  Array.from(
    new Set(
      (warnings ?? [])
        .filter((w): w is string => typeof w === "string" && w.trim() !== "")
        .map((w) => w.trim()),
    ),
  );

/**
 * How the toast is shown. `icon` is always set: react-hot-toast merges a toast
 * that reuses an id into the one still on screen, so a success after a warning
 * of the same action (assign an off-duty driver, then unassign) kept the old
 * "⚠️" icon with no warning line (QA round 3, R3-10). `undefined` clears it.
 */
export const actionToastPlan = (input: Omit<ActionToastInput, "key" | "title">) => {
  const lines = warningLines(input.warnings);
  const kind: "error" | "warning" | "success" = !input.ok
    ? "error"
    : lines.length
      ? "warning"
      : "success";
  return {
    kind,
    lines,
    duration: input.duration ?? (kind === "success" ? 4000 : 7000),
    icon: kind === "warning" ? "⚠️" : undefined,
  };
};

export const actionToast = ({ key, ok, title, warnings, duration }: ActionToastInput) => {
  const plan = actionToastPlan({ ok, warnings, duration });
  const { lines } = plan;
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
  const options = { id: `action-${key}`, duration: plan.duration, icon: plan.icon };
  if (plan.kind === "error") return toast.error(body, options);
  if (plan.kind === "warning") return toast(body, options);
  return toast.success(body, options);
};

/** Pull `warnings: string[]` out of an API response (any shape), if present. */
export const responseWarnings = (res: unknown): string[] => {
  const w = (res as { warnings?: unknown } | null | undefined)?.warnings;
  return Array.isArray(w) ? w.filter((x): x is string => typeof x === "string") : [];
};
