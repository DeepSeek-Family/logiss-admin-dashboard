/**
 * QA 23 Dec 2026 round 8 (P0): "updated" was shown while the mobility change
 * was lost (the form sent the name "Wheelchair", which the request builder
 * drops because the API takes the mobility id). A trip edit now says which
 * requested changes were not saved, in the same one toast:
 *  - changed in the form but not in the request (dropped on this side);
 *  - reported by the server as not saved (`ignoredFields`);
 *  - an older server without `ignoredFields`: the saved trip it returned
 *    differs from what was sent (a few plain fields only).
 */

/** Edit-form keys -> the API field that carries them, and the toast word. */
const FORM_FIELDS: { keys: string[]; api: string; label: string }[] = [
  { keys: ["mobility", "mobilityId", "mobilityRequirements"], api: "mobilityRequirements", label: "Mobility" },
  { keys: ["passengers", "passengerSeats"], api: "passengerSeats", label: "Passengers" },
  { keys: ["type", "tripType"], api: "tripType", label: "Trip type" },
  { keys: ["reason", "tripReason"], api: "tripReason", label: "Trip reason" },
  { keys: ["source", "programContext"], api: "programContext", label: "Program context" },
  { keys: ["notes", "tripNote"], api: "tripNote", label: "Driver instructions" },
  { keys: ["privateNotes", "internalPrivateNote"], api: "internalPrivateNote", label: "Private note" },
  { keys: ["scheduledDate", "serviceDate"], api: "serviceDate", label: "Date" },
  { keys: ["requestedPickup", "pickupTime", "scheduledTimeOfDay"], api: "pickupTime", label: "Pickup time" },
  { keys: ["appointmentTime"], api: "appointmentTime", label: "Appointment time" },
  { keys: ["returnTime"], api: "returnTime", label: "Return time" },
  { keys: ["pickupLocation"], api: "pickupLocation", label: "Pickup" },
  { keys: ["dropOffLocation"], api: "dropOffLocation", label: "Drop-off" },
  { keys: ["stopAddress"], api: "stopAddress", label: "Stop" },
];

/** Server field -> toast word (for `ignoredFields`). */
const API_LABELS: Record<string, string> = {
  ...Object.fromEntries(FORM_FIELDS.map((f) => [f.api, f.label])),
  pickupAddress: "Pickup address",
  dropOffAddress: "Drop-off address",
  stopAddressText: "Stop address",
  payerSource: "Payer",
};

/** Plain fields an older server's answer is checked on (no format changes). */
const ECHO_CHECKED = [
  "mobilityRequirements",
  "passengerSeats",
  "tripType",
  "tripReason",
  "programContext",
  "tripNote",
  "internalPrivateNote",
];

/** Labels of edited fields the request does not carry. */
export const unsentEditFields = (
  patch: Record<string, unknown>,
  payload: Record<string, unknown>,
): string[] =>
  FORM_FIELDS.filter(
    (f) => f.keys.some((k) => k in patch) && payload[f.api] === undefined,
  ).map((f) => f.label);

const plain = (v: unknown): unknown => {
  if (v == null || v === "") return null;
  if (typeof v === "object") {
    const id = (v as { _id?: unknown; id?: unknown })._id ?? (v as { id?: unknown }).id;
    return id != null ? String(id) : v;
  }
  return typeof v === "string" ? v.trim() : v;
};

/** Labels of sent fields the server did not save. */
export const serverUnsavedFields = (
  payload: Record<string, unknown>,
  res: unknown,
): string[] => {
  const r = (res ?? {}) as { ignoredFields?: unknown; data?: unknown };
  if (Array.isArray(r.ignoredFields)) {
    return r.ignoredFields.map((k) => API_LABELS[String(k)] ?? String(k));
  }
  const data = r.data as Record<string, unknown> | undefined;
  // Only a saved trip can be compared (not e.g. a payment answer).
  if (!data || typeof data !== "object" || !("_id" in data)) return [];
  return ECHO_CHECKED.filter(
    (k) =>
      payload[k] !== undefined &&
      k in data &&
      JSON.stringify(plain(payload[k])) !== JSON.stringify(plain(data[k])),
  ).map((k) => API_LABELS[k] ?? k);
};

/** "Mobility and Passengers were not saved." */
export const notSavedSentence = (labels: string[]): string | null => {
  const names = Array.from(new Set(labels));
  if (!names.length) return null;
  const list =
    names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `${list} ${names.length === 1 ? "was" : "were"} not saved.`;
};

/**
 * The one toast of a trip edit: title and ⚠ lines. When something requested
 * was not saved the title says so (never a plain "updated").
 */
export const editOutcome = (input: {
  ref: string;
  title: string;
  patch: Record<string, unknown>;
  payload: Record<string, unknown>;
  res: unknown;
  warnings: string[];
}): { title: string; warnings: string[] } => {
  const unsent = unsentEditFields(input.patch, input.payload);
  const fromServer = serverUnsavedFields(input.payload, input.res);
  if (!unsent.length && !fromServer.length) return { title: input.title, warnings: input.warnings };
  // The server already wrote its own sentence for its `ignoredFields`.
  const serverWroteIt = Array.isArray((input.res as { ignoredFields?: unknown } | null)?.ignoredFields);
  const sentence = notSavedSentence(serverWroteIt ? unsent : [...unsent, ...fromServer]);
  return {
    title: `Not every change to ${input.ref} was saved`,
    warnings: sentence ? [...input.warnings, sentence] : input.warnings,
  };
};
