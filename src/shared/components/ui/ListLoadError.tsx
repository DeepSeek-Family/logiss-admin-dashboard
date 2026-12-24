import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";

/** A list request failed or timed out: rows still shown are the last ones that loaded. */
export const ListLoadError = ({ onRetry }: { onRetry: () => void }) => (
  <div
    role="alert"
    className="flex shrink-0 flex-wrap items-center gap-3 rounded-xl border border-urgent/20 bg-urgent/5 px-4 py-2.5"
  >
    <AlertTriangle size={16} className="shrink-0 text-urgent" />
    <p className="min-w-0 flex-1 text-xs font-medium text-ink">
      The trips could not be loaded, so this list may be out of date.
    </p>
    <Button type="button" variant="outline" size="sm" onClick={onRetry}>
      Retry
    </Button>
  </div>
);
