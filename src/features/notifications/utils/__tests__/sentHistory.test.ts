import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { broadcastAudienceLabel, toSentLog } from "../sentHistory";

describe("QA 12/22 #10: Push Notifications Sent History", () => {
  it("reads the broadcast history, not the viewer's own inbox", () => {
    const page = readFileSync(resolve(__dirname, "../../PushNotificationsPage.tsx"), "utf8");
    expect(page).toContain("useGetBroadcastHistoryQuery");
    expect(page).not.toContain("useGetNotificationsQuery");
    const api = readFileSync(resolve(__dirname, "../../../../redux/api/pushNotificationsApi.ts"), "utf8");
    expect(api).toMatch(/getBroadcastHistory[\s\S]*?url: "\/notifications",\s*method: "GET"/);
  });

  it("labels the real audience and never defaults to Broadcast", () => {
    expect(broadcastAudienceLabel({ audience: ["USER"] })).toBe("Riders");
    expect(broadcastAudienceLabel({ audience: ["DRIVER", "DISPATCHER"] })).toBe("Drivers, Dispatchers");
    expect(broadcastAudienceLabel({ audience: ["ALL"] })).toBe("All (Riders & Drivers)");
    expect(broadcastAudienceLabel({ audience: ["USER"], userIds: ["a", "b"] })).toBe("Riders (2 selected)");
    expect(broadcastAudienceLabel({ audience: ["USER"], countyIds: ["c"] })).toBe("Riders (selected Funding Sources)");
    expect(broadcastAudienceLabel({})).toBe("Unknown");
  });

  it("shows the description as the body, not a copy of the title", () => {
    const log = toSentLog({
      _id: "1",
      title: "Office closed",
      description: "Closed on Dec 25.",
      audience: ["ALL"],
      createdAt: "2026-12-22T15:00:00.000Z",
    });
    expect(log).toEqual({
      id: "1",
      audienceLabel: "All (Riders & Drivers)",
      title: "Office closed",
      message: "Closed on Dec 25.",
      sentAt: "2026-12-22T15:00:00.000Z",
    });
  });
});
