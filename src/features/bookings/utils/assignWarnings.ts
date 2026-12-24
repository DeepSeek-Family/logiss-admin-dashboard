/**
 * Topics both the driver picker (client) and the server warn about. The two
 * word them differently ("X is off duty — assigned anyway" vs "X is off duty."),
 * so exact-text dedupe in the toast misses them (QA 2026-12-22 bug 5).
 */
const SHARED_TOPICS: readonly RegExp[] = [
  /\boff[ -]?duty\b/i,
  /\bvehicle may not fit\b/i,
  /\boverlapping trip\b|\balready has trip\b/i,
];

const clean = (list: readonly unknown[] | null | undefined): string[] =>
  (list ?? []).filter((w): w is string => typeof w === "string" && w.trim() !== "");

/**
 * Warnings for the one result toast of an assign: the server's warnings, plus
 * the picker's own ones that the server did not already cover. When the server
 * sent nothing, the picker's warnings are kept as they are.
 */
export const mergeAssignWarnings = (
  clientWarnings: readonly unknown[] | null | undefined,
  serverWarnings: readonly unknown[] | null | undefined,
): string[] => {
  const server = clean(serverWarnings);
  const covered = (w: string) =>
    SHARED_TOPICS.some((re) => re.test(w) && server.some((x) => re.test(x)));
  return [...clean(clientWarnings).filter((w) => !covered(w)), ...server];
};

/** Problems the server refuses without a written reason (booking.assignment.ts). */
const NEEDS_REASON =
  /\boverlap(?:s|ping)?\b|\balready has trip\b|\bvehicle may not fit\b|\bno active vehicle\b/i;

/** Off duty or an expiring document is only told; a conflict or vehicle problem needs a reason. */
export const warningsNeedReason = (warnings: readonly string[]): boolean =>
  warnings.some((w) => NEEDS_REASON.test(w));

export const ASSIGN_REASON_LABEL = "Reason for assigning anyway";

/** The typed reason goes with the assign, into the trip's audit trail. */
export const withAssignReason = <T extends Record<string, unknown>>(
  payload: T,
  reason?: string | null,
): T & { assignOverrideReason?: string } => {
  const text = String(reason ?? "")
    .trim()
    .slice(0, 500);
  return text ? { ...payload, assignOverrideReason: text } : payload;
};

/** The server refused an assign only because no reason was given. */
export const isAssignReasonRefusal = (err: unknown): boolean => {
  const e = err as { status?: number; data?: { message?: string } } | null;
  return e?.status === 409 && /enter a reason to assign anyway/i.test(e.data?.message ?? "");
};

/** Asks for that reason, then the same request is sent again with it. */
export const assignReasonConfirm = (message: string) => ({
  title: "Assign Driver",
  message,
  confirmText: "Assign Anyway",
  variant: "warning" as const,
  reasonLabel: ASSIGN_REASON_LABEL,
  reasonRequired: true,
});

export type AssignCheck = { warnings: string[]; needsReason?: boolean };

/** Pickups of one driver closer than this overlap (server: OVERLAP_MINUTES). */
const OVERLAP_MS = 60 * 60 * 1000;

/**
 * One driver for several ticked trips: what each trip runs into, plus ticked
 * trips that run into each other. A check that can't be loaded adds nothing;
 * the server still refuses a conflict without a reason.
 */
export const bulkAssignCheck = async (input: {
  trips: readonly { id: string; label: string; scheduledTime?: string }[];
  clientWarnings: readonly string[];
  check: (id: string) => Promise<AssignCheck>;
}): Promise<{ warnings: string[]; needsReason: boolean }> => {
  const checks = await Promise.all(
    input.trips.map((t) => input.check(t.id).catch((): AssignCheck => ({ warnings: [] }))),
  );
  const timed = input.trips
    .map((t) => ({ label: t.label, at: Date.parse(String(t.scheduledTime ?? "")) }))
    .filter((t) => Number.isFinite(t.at))
    .sort((a, b) => a.at - b.at);
  const together = new Set<string>();
  for (let i = 1; i < timed.length; i += 1) {
    if (timed[i].at - timed[i - 1].at < OVERLAP_MS) {
      together.add(timed[i - 1].label).add(timed[i].label);
    }
  }
  const warnings = [
    ...mergeAssignWarnings(
      input.clientWarnings,
      checks.flatMap((c, i) => c.warnings.map((w) => `${input.trips[i].label}: ${w}`)),
    ),
    ...(together.size ? [`Selected trips overlap each other: ${[...together].join(", ")}.`] : []),
  ];
  return {
    warnings,
    needsReason: checks.some((c) => c.needsReason) || warningsNeedReason(warnings),
  };
};
