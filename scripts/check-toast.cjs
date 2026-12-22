/**
 * One user action → at most one toast (rule from 2026-12-22).
 *
 * New code shows feedback through `actionToast` (src/shared/feedback/actionToast.tsx),
 * which keys the toast by action and puts warnings inside it as extra lines. This check
 * fails when a .ts/.tsx file under src/ imports `react-hot-toast` directly and is not on
 * the allowlist below. ESLint here only lints .js/.jsx, hence a script.
 */
const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "..");
const SRC = path.join(ROOT, "src");
const EXTENSIONS = new Set([".ts", ".tsx"]);

/** Files that own toast plumbing and may import react-hot-toast. */
const INFRASTRUCTURE = [
  "src/shared/feedback/actionToast.tsx",
  "src/features/notifications/components/UrgentToast.tsx",
  "src/hooks/useAdminSocket.ts",
  "src/App.tsx",
  "src/redux/store.ts",
  "src/redux/baseApi.ts",
];

/**
 * legacy — convert to actionToast.
 * These still call react-hot-toast directly. Remove a line once its file uses actionToast;
 * never add a new one.
 */
const LEGACY = [
  "src/features/auth/ResetPasswordPage.tsx",
  "src/features/auth/components/ForgotPasswordForm.tsx",
  "src/features/auth/components/ResetPasswordForm.tsx",
  "src/features/auth/components/VerifyOtpForm.tsx",
  "src/features/bookings/BookingsPage.tsx",
  "src/features/bookings/components/BookingForm.tsx",
  "src/features/bookings/components/RandomAssignButton.tsx",
  "src/features/cms/CmsPage.tsx",
  "src/features/cms/components/FacilitiesPanel.tsx",
  "src/features/cms/components/FaqPanel.tsx",
  "src/features/drivers/DriversPage.tsx",
  "src/features/fleet/components/VehicleDriverAssignCard.tsx",
  "src/features/fundingSourceSetup/CreateMobilityModal.tsx",
  "src/features/fundingSourceSetup/FundingSourceSetupPage.tsx",
  "src/features/fundingSourceSetup/RiderEligibilityPanel.tsx",
  "src/features/fundingSources/FundingSourcesPage.tsx",
  "src/features/liveTrips/LiveTripsPage.tsx",
  "src/features/notifications/NotificationsPage.tsx",
  "src/features/notifications/components/SendBroadcastModal.tsx",
  "src/features/notifications/components/SendPushNotificationModal.tsx",
  "src/features/notifyManagement/components/DeliveriesTab.tsx",
  "src/features/notifyManagement/components/EventTextModal.tsx",
  "src/features/notifyManagement/components/EventsTab.tsx",
  "src/features/notifyManagement/components/PersonNotificationsSection.tsx",
  "src/features/notifyManagement/components/RoutingTab.tsx",
  "src/features/notifyManagement/components/TimingTab.tsx",
  "src/features/reports/components/CreateReportModal.tsx",
  "src/features/reports/components/DetailPanel.tsx",
  "src/features/riders/RidersPage.tsx",
  "src/features/riders/components/CreateRiderModal.tsx",
  "src/features/settings/ProfilePage.tsx",
  "src/features/settings/components/MfaCard.tsx",
  "src/features/settings/components/NotificationPrefsCard.tsx",
  "src/features/transactions/TransactionsPage.tsx",
  "src/features/tripHistory/TripHistoryPage.tsx",
  "src/features/tripHistory/components/TripDetailsModal.tsx",
  "src/features/userAccess/UserAccessPage.tsx",
  "src/features/userAccess/components/AccessScopeModal.tsx",
  "src/features/userAccess/components/InvitationsPanel.tsx",
  "src/features/userAccess/components/RoleEditorModal.tsx",
  "src/features/userAccess/components/RolesPanel.tsx",
  "src/hooks/useFleet.ts",
  "src/router/PrivateRoute.tsx",
  "src/shared/components/layout/MainLayout.tsx",
  "src/utils/authSession.ts",
];

const ALLOWED = new Set([...INFRASTRUCTURE, ...LEGACY]);
const IMPORT_RE =
  /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|^\s*import\s+)["']react-hot-toast(?:\/[^"']*)?["']/m;

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return walk(full);
    return EXTENSIONS.has(path.extname(entry.name)) ? [full] : [];
  });

const violations = [];
for (const file of walk(SRC)) {
  const rel = path.relative(ROOT, file).split(path.sep).join("/");
  if (ALLOWED.has(rel)) continue;
  const content = fs.readFileSync(file, "utf8");
  if (!IMPORT_RE.test(content)) continue;
  const line = content.split(/\r?\n/).findIndex((l) => l.includes("react-hot-toast")) + 1;
  violations.push(
    `${rel}:${line}: imports react-hot-toast. Use actionToast from "@/shared/feedback/actionToast" ` +
      "(one user action → one toast; warnings go inside it).",
  );
}

if (violations.length) {
  console.error("Toast check failed:\n");
  for (const v of violations) console.error(`- ${v}`);
  process.exit(1);
}

const stale = LEGACY.filter((rel) => {
  const full = path.join(ROOT, rel);
  return !fs.existsSync(full) || !IMPORT_RE.test(fs.readFileSync(full, "utf8"));
});
if (stale.length) {
  console.log(
    `Toast check: ${stale.length} legacy allowlist entr${stale.length === 1 ? "y is" : "ies are"} ` +
      `no longer needed (remove from scripts/check-toast.cjs):\n- ${stale.join("\n- ")}`,
  );
}
console.log("Toast check passed.");
