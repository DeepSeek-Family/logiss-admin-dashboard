import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/shared/components/ui";
import { isNewVersionLive, runningEntryScript } from "@/shared/utils/newVersion";

const CHECK_EVERY_MS = 10 * 60 * 1000;
/** Switching tabs back and forth does not ask the server each time. */
const MIN_GAP_MS = 60 * 1000;

/** "A new version is available": never reloads by itself (unsaved forms). */
export const NewVersionBar = () => {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    if (available) return;
    const running = runningEntryScript();
    if (!running) return;
    let last = Date.now();
    let stopped = false;
    const check = async () => {
      if (document.visibilityState !== "visible" || Date.now() - last < MIN_GAP_MS) return;
      last = Date.now();
      if ((await isNewVersionLive(running)) && !stopped) setAvailable(true);
    };
    const timer = window.setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
    };
  }, [available]);

  if (!available) return null;
  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center gap-3 border-b border-line-2 bg-primary-tint px-4 py-2 sm:px-6"
    >
      <RefreshCw size={16} className="shrink-0 text-primary" />
      <p className="min-w-0 flex-1 text-xs font-medium text-ink">
        A new version of the dashboard is available. Save your work, then reload.
      </p>
      <Button type="button" variant="outline" size="sm" onClick={() => window.location.reload()}>
        Reload
      </Button>
    </div>
  );
};
