// QA 23 Dec 2026 round 8 (P2): picking an address suggestion in Trip details
// > Edit Details closed the panel and lost the edit. The list is portaled to
// <body> with its own z-index; it was z-[90], under the z-[100] modal overlay,
// so the click landed on the overlay's backdrop (onClick = onClose).
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../../../..");
const INPUT = readFileSync(resolve(__dirname, "../GoogleAddressInput.tsx"), "utf8");

const zOf = (cls: string) => Number(/z-\[(\d+)\]/.exec(cls)?.[1] ?? NaN);

const tsxFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "__tests__" ? [] : tsxFiles(path);
    return path.endsWith(".tsx") ? [path] : [];
  });

describe("address suggestions sit above every modal overlay", () => {
  const listZ = zOf(/SUGGESTION_LIST_Z_CLASS = "([^"]+)"/.exec(INPUT)?.[1] ?? "");

  it("the listbox uses the shared z-index class", () => {
    expect(INPUT).toMatch(/role="listbox"[\s\S]{0,200}className=\{`fixed \$\{SUGGESTION_LIST_Z_CLASS\}/);
    expect(INPUT).not.toContain("fixed z-[90]");
  });

  it("is above the Trip details overlay (z-[100]) and every other fixed full-screen layer", () => {
    const overlays = tsxFiles(SRC)
      .flatMap((file) => readFileSync(file, "utf8").match(/fixed inset-0[^"`]*z-\[\d+\]/g) ?? [])
      .map(zOf);
    const tripDetails = readFileSync(
      join(SRC, "features/tripHistory/components/TripDetailsModal.tsx"),
      "utf8",
    ).match(/fixed inset-0[^"`]*z-\[\d+\]/);
    expect(tripDetails).not.toBeNull();
    expect(overlays.length).toBeGreaterThan(3);
    expect(listZ).toBeGreaterThan(Math.max(...overlays));
  });

  it("a mousedown in the list keeps focus in the input (blur would close it first)", () => {
    expect(INPUT).toMatch(/role="listbox"[\s\S]{0,400}onMouseDown=\{\(e\) => e\.preventDefault\(\)\}/);
  });
});
