// Page-level permission matrix — Admin assigns allowed route paths per Dispatch user.
export interface PermItem {
  key: string;
  label: string;
  path: string;
}
export interface PermGroup {
  group: string;
  perms: PermItem[];
}

/** Route for step 8 "Fare & Payment" in the manual booking form. */
export const BOOKING_PRICE_PERMISSION = "/bookings/fare-payment";

export const PERMISSION_GROUPS: PermGroup[] = [
  {
    group: "Core Operations",
    perms: [
      { key: "/dashboard", label: "Dashboard", path: "/dashboard" },
      { key: "/operations", label: "Operations", path: "/operations" },
      { key: "/bookings", label: "Bookings", path: "/bookings" },
      {
        key: BOOKING_PRICE_PERMISSION,
        label: "Fare & Payment (booking step 8)",
        path: BOOKING_PRICE_PERMISSION,
      },
      { key: "/live", label: "Live Trips", path: "/live" },
    ],
  },
  {
    group: "Fleet & Users",
    perms: [
      { key: "/drivers", label: "Drivers", path: "/drivers" },
      { key: "/riders", label: "Riders", path: "/riders" },
      { key: "/applications", label: "Driver Applications", path: "/applications" },
      { key: "/fleet", label: "Fleet", path: "/fleet" },
      { key: "/fleet/:id", label: "Fleet Details", path: "/fleet/:id" },
    ],
  },
  {
    group: "Trips & Coverage",
    perms: [
      { key: "/trips", label: "Trip History", path: "/trips" },
      { key: "/schedule", label: "Scheduled Trips", path: "/schedule" },
    ],
  },
  {
    group: "Reports & Finance",
    perms: [
      { key: "/reports", label: "Reports", path: "/reports" },
      { key: "/finance", label: "Finance", path: "/finance" },
      { key: "/transactions", label: "Transactions", path: "/transactions" },
    ],
  },
  {
    group: "System & Management",
    perms: [
      { key: "/staff", label: "User & Role Management", path: "/staff" },
      { key: "/cms", label: "CMS", path: "/cms" },
      { key: "/push", label: "Push Notifications", path: "/push" },
      { key: "/notifications", label: "Notifications", path: "/notifications" },
      { key: "/settings", label: "Settings", path: "/settings" },
      {
        key: "/settings/notifications",
        label: "Notification Management",
        path: "/settings/notifications",
      },
      { key: "/profile", label: "Profile", path: "/profile" },
      { key: "/dashboard/system-logs", label: "System Logs", path: "/dashboard/system-logs" },
      {
        key: "/funding-sources",
        label: "Funding Sources",
        path: "/funding-sources",
      },
      {
        key: "/funding-source-setup",
        label: "Funding Source Setup",
        path: "/funding-source-setup",
      },
      {
        key: "/driver-tracking",
        label: "Driver Tracking",
        path: "/driver-tracking",
      },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.perms.map((p) => p.key));

export const DEFAULT_DISPATCH_PERMISSIONS = [
  "/dashboard",
  "/operations",
  "/bookings",
  "/live",
  "/drivers",
  "/riders",
  "/trips",
  "/schedule",
  "/reports",
  "/dashboard/system-logs",
];

export const ROLE_LABEL: Record<string, string> = {
  admin: "Admin",
  dispatcher: "Dispatch",
  facility: "Facility User",
};

export const ROLE_PERMISSIONS: Record<string, string[]> = {
  admin: ALL_PERMISSIONS,
  dispatcher: DEFAULT_DISPATCH_PERMISSIONS,
  facility: ["/bookings", "/create-booking", "/trips"],
};

/** True when the given role or user accessScope is allowed the page route. */
export const can = (
  role: string | null | undefined,
  key: string,
  accessScope?: string[],
): boolean => {
  if (!role) return false;
  if (role === "admin") return true;
  if (accessScope && Array.isArray(accessScope)) {
    const cleanKey = key.startsWith("/") ? key : `/${key}`;
    const rawKey = key.replace(/^\//, "");
    return accessScope.includes(cleanKey) || accessScope.includes(rawKey);
  }
  return ROLE_PERMISSIONS[role]?.includes(key) ?? false;
};

// ---- QA-17: action permissions (same rules as the backend) --------------

export const CRUD_ACTIONS = ["view", "create", "edit", "delete", "export"] as const;
export type CrudAction = (typeof CRUD_ACTIONS)[number];

export const BOOKING_ACTIONS = [
  { key: "approve", label: "Approve trips" },
  { key: "assign", label: "Assign / unassign drivers" },
  { key: "cancel", label: "Cancel / no-show" },
  { key: "override", label: "Override funding source rules" },
] as const;
export type BookingAction = (typeof BOOKING_ACTIONS)[number]["key"];
export type PermissionAction = CrudAction | BookingAction;

const ACTION_SET = new Set<string>([...CRUD_ACTIONS, ...BOOKING_ACTIONS.map((a) => a.key)]);
const PERSONAL_PAGES = new Set(["/profile", "/notifications"]);

/** "/fleet/:id:edit" → ["/fleet/:id", "edit"]; a bare page → [page, null]. */
export const splitPermission = (permission: string): [string, string | null] => {
  const i = permission.lastIndexOf(":");
  if (i > 0 && ACTION_SET.has(permission.slice(i + 1))) {
    return [permission.slice(0, i), permission.slice(i + 1)];
  }
  return [permission, null];
};

/**
 * QA 25 Dec 2026: how many of a role's permissions the editor can show. Older
 * roles also hold pages the dashboard no longer has ("/coverage", "/support");
 * they are kept on save but have no box to tick, so counting them made the
 * number 10 higher than the boxes.
 */
export const visiblePermissions = (permissions: Iterable<string>): string[] => {
  const pages = new Set(ALL_PERMISSIONS);
  return [...permissions].filter((p) => pages.has(splitPermission(p)[0]));
};

/** A bare page (old page tick) allows every action on it. */
export const hasPermission = (
  permissions: readonly string[] | Set<string>,
  page: string,
  action: PermissionAction,
): boolean => {
  const set = permissions instanceof Set ? permissions : new Set(permissions);
  if (set.has(page)) return true;
  if (PERSONAL_PAGES.has(page)) {
    for (const p of set) if (splitPermission(p)[0] === page) return true;
  }
  return set.has(`${page}:${action}`);
};
