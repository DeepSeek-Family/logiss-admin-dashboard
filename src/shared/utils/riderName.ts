/** Anything that may carry a rider's name (API user, mapped rider, plain string). */
export type RiderNameSource =
  | {
      firstName?: string | null;
      lastName?: string | null;
      name?: string | null;
      fullName?: string | null;
    }
  | string
  | null
  | undefined;

const clean = (v: unknown): string => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

/**
 * QA 2026-12-19 (p.6): one rider name everywhere — "First Last".
 * Missing parts are skipped; with neither part, the existing `name` /
 * `fullName` is used; otherwise `fallback`.
 */
export const formatRiderName = (r: RiderNameSource, fallback = ""): string => {
  if (!r) return fallback;
  if (typeof r === "string") return clean(r) || fallback;
  const structured = [clean(r.firstName), clean(r.lastName)].filter(Boolean).join(" ");
  return structured || clean(r.name) || clean(r.fullName) || fallback;
};
