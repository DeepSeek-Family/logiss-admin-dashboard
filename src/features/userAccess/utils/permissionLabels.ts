import {
  ALL_PERMISSIONS,
  BOOKING_ACTIONS,
  CRUD_ACTIONS,
  PERMISSION_GROUPS,
  ROLE_PERMISSIONS,
  splitPermission,
} from "../permissions";

const normalizeKey = (key: string) => (key.startsWith("/") ? key : `/${key}`);

export interface ResolvedPermission {
  key: string;
  label: string;
  group: string;
  /** What a role allows on the page, e.g. "View, Edit" (roles only). */
  actions?: string;
}

export function resolvePermissions(keys: string[]): ResolvedPermission[] {
  const wanted = new Set(keys.map(normalizeKey));
  const resolved: ResolvedPermission[] = [];

  PERMISSION_GROUPS.forEach((g) => {
    g.perms.forEach((p) => {
      if (wanted.has(p.key)) {
        resolved.push({ key: p.key, label: p.label, group: g.group });
        wanted.delete(p.key);
      }
    });
  });

  wanted.forEach((key) => {
    resolved.push({ key, label: key.replace(/^\//, ""), group: "Other" });
  });

  return resolved;
}

const ACTION_LABELS: [string, string][] = [
  ...CRUD_ACTIONS.map((a): [string, string] => [a, a[0].toUpperCase() + a.slice(1)]),
  ...BOOKING_ACTIONS.map((a): [string, string] => [a.key, a.label]),
];

/** A role's permissions as one item per page, with its allowed actions. */
export function resolveRolePermissions(permissions: string[]): ResolvedPermission[] {
  const byPage = new Map<string, Set<string | null>>();
  permissions.forEach((permission) => {
    const [page, action] = splitPermission(normalizeKey(permission));
    byPage.set(page, (byPage.get(page) ?? new Set<string | null>()).add(action));
  });
  return resolvePermissions([...byPage.keys()]).map((item) => {
    const actions = byPage.get(item.key);
    return {
      ...item,
      // A bare page allows every action on it.
      actions: actions?.has(null)
        ? "All actions"
        : ACTION_LABELS.filter(([key]) => actions?.has(key))
            .map(([, label]) => label)
            .join(", "),
    };
  });
}

/**
 * The pages a role reaches, as a custom page list ("/bookings:view" → "/bookings").
 * Used when an admin switches a user from a role to "Custom pages" (QA-17), so the
 * role's pages start ticked instead of the list starting empty.
 */
export function rolePages(permissions: string[]): string[] {
  return [...new Set(permissions.map((p) => splitPermission(normalizeKey(p))[0]))];
}

/** True when some page of the role is limited to certain actions (e.g. view only). */
export function roleHasActionLimits(permissions: string[]): boolean {
  const pages = new Map<string, boolean>();
  permissions.forEach((p) => {
    const [page, action] = splitPermission(normalizeKey(p));
    pages.set(page, (pages.get(page) ?? false) || action === null);
  });
  return [...pages.values()].some((whole) => !whole);
}

export function permissionsForUser(user: {
  role?: string;
  permissions?: string[];
  roleId?: string | null;
  rolePermissions?: string[];
}): ResolvedPermission[] {
  const role = (user.role || "dispatcher").toLowerCase();
  if (role === "admin") {
    return resolvePermissions(ALL_PERMISSIONS);
  }
  if (role === "facility") {
    return resolvePermissions(ROLE_PERMISSIONS.facility || []);
  }
  // Access comes from the role; the user's own page list is empty then.
  if (user.roleId) return resolveRolePermissions(user.rolePermissions ?? []);
  const scope = user.permissions?.length ? user.permissions : [];
  return resolvePermissions(scope);
}
