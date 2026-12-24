import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { tripStatusStyle, tripStatusSwatch } from "@/shared/components/ui/tripStatusConfig";

// QA round 6 #15: "Confirmed" was amber on Unassigned cards (hard-coded
// warning badge), blue in the agenda, and missing from the legend.
describe("Confirmed has one colour on the Schedule tab", () => {
  const tab = readFileSync(resolve(__dirname, "../../components/ScheduleTab.tsx"), "utf8");

  it("is blue (primary) in the shared map", () => {
    expect(tripStatusStyle("confirmed").variant).toBe("primary");
    expect(tripStatusSwatch("confirmed")).toBe("bg-primary/40");
  });
  it("Unassigned cards use the shared status badge, not a fixed amber one", () => {
    expect(tab).not.toMatch(/<Badge variant="warning"[^>]*>\s*\{String\(trip\.status/);
    expect(tab).toMatch(/<TripStatusBadge\s+status=\{String\(trip\.status/);
  });
  it("the legend lists Confirmed", () => {
    const legend = tab.match(/LEGEND_STATUSES = \[([\s\S]*?)\]/)?.[1] ?? "";
    expect(legend).toContain('"confirmed"');
  });
});
