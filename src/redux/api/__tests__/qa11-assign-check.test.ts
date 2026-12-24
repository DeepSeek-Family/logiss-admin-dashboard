import { configureStore } from "@reduxjs/toolkit";
import { afterEach, describe, expect, it, vi } from "vitest";
import { baseApi } from "../../baseApi";
import { runAssignCheck } from "../useAssignCheck";

const setup = (answer: (id: string) => Promise<Response>) => {
  const fetchMock = vi.fn((req: Request) => answer(/booking\/([^/]+)\/assign-check/.exec(req.url)![1]));
  vi.stubGlobal("fetch", fetchMock);
  const store = configureStore({
    reducer: { [baseApi.reducerPath]: baseApi.reducer, auth: () => ({ token: null }) },
    middleware: (d) => d().concat(baseApi.middleware),
  });
  return { fetchMock, check: (id: string) => runAssignCheck(store.dispatch as never, { id, driverId: "d" }) };
};
const json = (warnings: string[], ms: number) =>
  new Promise<Response>((r) =>
    setTimeout(() => r(new Response(JSON.stringify({ data: { warnings, needsReason: warnings.length > 0 } }), { headers: { "Content-Type": "application/json" } })), ms),
  );
afterEach(() => vi.unstubAllGlobals());

describe("assign check of several trips at once (QA 24 Dec 2026)", () => {
  it("every trip gets its own answer, whatever order they arrive in", async () => {
    const { check } = setup((id) => json(id === "b" ? [] : [`w-${id}`], id === "a" ? 30 : 5));
    expect(await Promise.all(["a", "b", "c"].map(check))).toEqual([
      { warnings: ["w-a"], needsReason: true },
      { warnings: [], needsReason: false },
      { warnings: ["w-c"], needsReason: true },
    ]);
  });
  it("one failed check rejects", async () => {
    const { check } = setup((id) => (id === "a" ? json([], 5) : Promise.reject(new Error("net"))));
    const r = await Promise.allSettled(["a", "b"].map(check));
    expect(r.map((x) => x.status)).toEqual(["fulfilled", "rejected"]);
  });
  it("the same trip is asked again next time (never an old answer)", async () => {
    const { check, fetchMock } = setup(() => json([], 1));
    await check("a");
    await check("a");
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
