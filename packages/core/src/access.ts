/**
 * UI hints read from /me `access` (architecture §6.3, owner constraint 4.2a-3).
 *
 * These only decide what to SHOW. They are not permission checks: Rails
 * (Pundit) authorizes every request, and a 403 stays possible and handled.
 * Nothing here interprets a permission, infers one from the role, widens a
 * scope, or decides eligibility. It reads exactly what the API returned.
 */
import type { MeAccess } from "@3asb/api";

export type PermissionScope = MeAccess["scopes"][string];

/** True when /me lists the permission. An owner's list already holds every permission. */
export function hasPermissionHint(access: Pick<MeAccess, "permissions">, permission: string): boolean {
  return access.permissions.includes(permission);
}

/** True when /me lists at least one of the permissions (for example, to show a navigation group). */
export function hasAnyPermissionHint(access: Pick<MeAccess, "permissions">, permissions: readonly string[]): boolean {
  return permissions.some((permission) => access.permissions.includes(permission));
}

/** The scope /me reports for a permission, unchanged, or null when it has none. */
export function permissionScopeHint(access: Pick<MeAccess, "scopes">, permission: string): PermissionScope | null {
  return Object.hasOwn(access.scopes, permission) ? (access.scopes[permission] ?? null) : null;
}

/** True only when /me reports the self-service entry as exactly `true`. */
export function selfServiceHint(access: Pick<MeAccess, "self_service">, key: string): boolean {
  return Object.hasOwn(access.self_service, key) && access.self_service[key] === true;
}
