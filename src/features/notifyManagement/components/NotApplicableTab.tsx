import { Card } from "@/shared/components/ui";
import type { NotifyCatalog } from "@/redux/api/notifyApi";

const idNumber = (id: string) => Number(id.replace(/\D/g, "")) || 0;

export const NotApplicableTab = ({ catalog }: { catalog: NotifyCatalog }) => {
  const rows = Object.entries(catalog.notApplicable ?? {}).sort(
    ([a], [b]) => idNumber(a) - idNumber(b),
  );
  return (
    <Card>
      <div className="px-5 py-3 bg-bg border-b border-line-2">
        <p className="text-sm font-semibold text-ink">Not applicable</p>
        <p className="text-xs text-ink-4 mt-0.5">
          Rows of the notification list that do not fit how the product works, and why.
        </p>
      </div>
      {rows.length === 0 ? (
        <p className="px-5 py-6 text-sm text-ink-4">Nothing listed.</p>
      ) : (
        <div className="divide-y divide-line-2">
          {rows.map(([id, row]) => (
            <div key={id} className="flex gap-4 px-5 py-3">
              <span className="w-16 shrink-0 text-xs font-semibold text-ink-3 pt-0.5">{id}</span>
              <div>
                <p className="text-sm font-semibold text-ink">{row.title}</p>
                <p className="text-sm text-ink-2 mt-0.5">{row.reason}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </Card>
  );
};
