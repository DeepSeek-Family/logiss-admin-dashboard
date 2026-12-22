/**
 * QA 12/22 #10: Sent History lists broadcasts (GET /notifications), not the
 * viewer's own bell inbox (GET /notification). The inbox held staff alerts such
 * as "Call the rider" (no audience field, so they showed as "Broadcast").
 */
export interface IBroadcastHistoryItem {
  _id: string;
  title?: string;
  description?: string;
  audience?: string[] | string;
  countyIds?: unknown[];
  userIds?: unknown[];
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface SentLog {
  id: string;
  audienceLabel: string;
  title: string;
  message: string;
  sentAt: string;
}

const AUDIENCE_LABELS: Record<string, string> = {
  ALL: "All (Riders & Drivers)",
  USER: "Riders",
  DRIVER: "Drivers",
  DISPATCHER: "Dispatchers",
};

export const broadcastAudienceLabel = (item: Pick<IBroadcastHistoryItem, "audience" | "countyIds" | "userIds">) => {
  const list = (Array.isArray(item.audience) ? item.audience : item.audience ? [item.audience] : [])
    .map((a) => String(a).toUpperCase())
    .filter(Boolean);
  if (!list.length) return "Unknown";
  const names = list.includes("ALL")
    ? [AUDIENCE_LABELS.ALL, ...list.filter((a) => a === "DISPATCHER").map((a) => AUDIENCE_LABELS[a])]
    : list.map((a) => AUDIENCE_LABELS[a] ?? a);
  let label = names.join(", ");
  if (item.userIds?.length) label += ` (${item.userIds.length} selected)`;
  else if (item.countyIds?.length) label += " (selected Funding Sources)";
  return label;
};

export const toSentLog = (item: IBroadcastHistoryItem): SentLog => ({
  id: item._id,
  audienceLabel: broadcastAudienceLabel(item),
  title: item.title?.trim() || "Notification",
  message: item.description?.trim() || "",
  sentAt: item.createdAt || item.updatedAt || "",
});
