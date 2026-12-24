import { describe, expect, it, vi } from "vitest";
import { entryScriptOf, isNewVersionLive } from "../newVersion";

const page = (name: string) =>
  `<head><script type="module" crossorigin src="/assets/${name}"></script></head>`;
const serve = (body: string, ok = true) =>
  vi.fn(async () => ({ ok, text: async () => body })) as unknown as typeof fetch;

describe("QA 24 Dec 2026 #5: a new version is available", () => {
  it("reads the build's entry script; none in development", () => {
    expect(entryScriptOf(page("index-AAA.js"))).toBe("/assets/index-AAA.js");
    expect(entryScriptOf('<script type="module" src="/src/main.tsx"></script>')).toBeNull();
  });

  it("says so only when the server serves another build", async () => {
    expect(await isNewVersionLive("/assets/index-AAA.js", serve(page("index-BBB.js")))).toBe(true);
    expect(await isNewVersionLive("/assets/index-AAA.js", serve(page("index-AAA.js")))).toBe(false);
  });

  it("asks past the browser cache", async () => {
    const load = serve(page("index-AAA.js"));
    await isNewVersionLive("/assets/index-AAA.js", load);
    expect(load).toHaveBeenCalledWith("/", { cache: "no-store" });
  });

  it("stays quiet when offline, on a server error or an unknown page", async () => {
    const offline = vi.fn(async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch;
    expect(await isNewVersionLive("/assets/index-AAA.js", offline)).toBe(false);
    expect(await isNewVersionLive("/assets/index-AAA.js", serve(page("index-BBB.js"), false))).toBe(false);
    expect(await isNewVersionLive("/assets/index-AAA.js", serve("<h1>Maintenance</h1>"))).toBe(false);
    expect(await isNewVersionLive(null, serve(page("index-BBB.js")))).toBe(false);
  });
});
