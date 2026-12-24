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
