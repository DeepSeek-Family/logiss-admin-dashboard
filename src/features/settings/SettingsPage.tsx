import { Link } from "react-router-dom";
import { BellRing } from "lucide-react";
import { NotificationPrefsCard, SecurityTab } from "@/features/settings";
import { ROUTES } from "@/constants/routes";
import { can } from "@/features/userAccess/permissions";
import { useAccessScope, useMyDataScope } from "@/features/userAccess/useAccessScope";

const Settings = ({ role }: { role?: string | null }) => {
  const accessScope = useAccessScope();
  const myDataScope = useMyDataScope();
  const canManageNotifications =
    role === "admin" ||
    (!myDataScope && can(role, ROUTES.notificationSettings, accessScope));
  return (
    <div className="w-full max-w-6xl mx-auto pb-16 px-4   duration-300">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="type-page-title">System Settings</h1>
          <p className="text-ink-3 font-semibold mt-1 tracking-normal">
            Security and account preferences
          </p>
        </div>
        {canManageNotifications && (
          <Link
            to={ROUTES.notificationSettings}
            className="inline-flex items-center justify-center gap-2 rounded-lg font-semibold min-h-9 px-4 py-2 type-body-sm bg-white border border-line text-ink-2 hover:bg-bg transition-colors"
          >
            <BellRing size={18} /> Notification Management
          </Link>
        )}
      </div>

      <div className="w-full">
        <SecurityTab />
        <div className="mt-4">
          <NotificationPrefsCard />
        </div>
      </div>
    </div>
  );
};

export default Settings;
