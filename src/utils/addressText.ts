/**
 * QA-15: one clean street address for display (same rule as the server's
 * normalizeAddressText). Phones' reverse geocoding gives the house number as
 * its own part, so older trips can hold "400, 400 Southlake Blvd".
 */
export const normalizeAddressText = (value?: string | null): string => {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!text) return text;
  const deduped = text.replace(/^(\d+[A-Za-z]?(?:-\d+)?)\s*,\s*\1\s+/, "$1 ");
  const parts = deduped.split(",").map((part) => part.trim()).filter(Boolean);
  const out: string[] = [];
  for (const part of parts) {
    const prev = out[out.length - 1];
    if (prev && prev.toLowerCase() === part.toLowerCase()) continue;
    if (prev && /^\d+[A-Za-z]?$/.test(prev) && part.toLowerCase().startsWith(`${prev.toLowerCase()} `)) {
      out[out.length - 1] = part;
      continue;
    }
    out.push(part);
  }
  return out.join(", ");
};
