/** QA 24 Dec 2026: tells an open tab that a newer dashboard was deployed. */

/** The build's entry script ("/assets/index-<hash>.js"): a new name per changed build. */
export const entryScriptOf = (html: string): string | null =>
  html.match(/<script[^>]+src="([^"]*\/assets\/index-[^"]+\.js)"/)?.[1] ?? null;

/** Entry script this tab runs; null in development (nothing to compare). */
export const runningEntryScript = (doc: Document = document): string | null =>
  entryScriptOf(
    Array.from(doc.querySelectorAll("script[src]"), (s) => `<script src="${s.getAttribute("src")}"></script>`).join(""),
  );

/** True only when the server surely serves another build; any failure is "no". */
export const isNewVersionLive = async (
  running: string | null,
  load: typeof fetch = fetch,
): Promise<boolean> => {
  if (!running) return false;
  try {
    const res = await load("/", { cache: "no-store" });
    if (!res.ok) return false;
    const live = entryScriptOf(await res.text());
    return live !== null && live !== running;
  } catch {
    return false;
  }
};
