import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * Stand-in for react-hot-toast's store: a toast that reuses an id is merged
 * into the one on screen (`{ ...old, ...new }`), exactly like the library.
 */
const store = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock("react-hot-toast", () => {
  const put = (type: string) => (message: unknown, opts: Record<string, unknown> = {}) => {
    const id = String(opts.id);
    store.set(id, { ...(store.get(id) ?? {}), type, message, ...opts });
    return id;
  };
  const toast = Object.assign(put("blank"), { success: put("success"), error: put("error") });
  return { default: toast, toast };
});

import { actionToast, actionToastPlan, responseWarnings, warningLines } from "../actionToast";

describe("responseWarnings", () => {
  it("reads string warnings from an API response", () => {
    expect(responseWarnings({ warnings: ["a", 1, "b"] })).toEqual(["a", "b"]);
    expect(responseWarnings(null)).toEqual([]);
  });
});

describe("R3-10: warning style only with a real warning", () => {
  beforeEach(() => store.clear());

  it("blank / missing warnings are a plain success", () => {
    for (const warnings of [undefined, [], ["", "   ", null, undefined, false]] as const) {
      const plan = actionToastPlan({ ok: true, warnings });
      expect(plan.kind).toBe("success");
      expect(plan.icon).toBeUndefined();
      expect(plan.lines).toEqual([]);
      expect(plan.duration).toBe(4000);
    }
  });

  it("one non-empty warning gives the warning style and one line", () => {
    const plan = actionToastPlan({ ok: true, warnings: [" X is off duty. ", "X is off duty."] });
    expect(plan).toMatchObject({ kind: "warning", icon: "⚠️", lines: ["X is off duty."], duration: 7000 });
    expect(warningLines(["a", "a", " "])).toEqual(["a"]);
  });

  it("unassign right after an assign-with-warning does not keep the warning icon", () => {
    actionToast({ key: "assign:1", ok: true, title: "Driver assigned to #T", warnings: ["X is off duty."] });
    expect(store.get("action-assign:1")).toMatchObject({ type: "blank", icon: "⚠️" });
    actionToast({ key: "assign:1", ok: true, title: "Driver unassigned from #T", warnings: [] });
    const shown = store.get("action-assign:1")!;
    expect(shown.type).toBe("success");
    expect(shown.icon).toBeUndefined();
    expect(shown.message).toBe("Driver unassigned from #T");
  });

  it("an error after a warning of the same action drops the warning icon too", () => {
    actionToast({ key: "assign:2", ok: true, title: "t", warnings: ["w"] });
    actionToast({ key: "assign:2", ok: false, title: "Failed to unassign driver" });
    expect(store.get("action-assign:2")).toMatchObject({ type: "error", icon: undefined });
  });
});
