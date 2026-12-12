import type { Role } from "./types";

/** Roles that may sign in to the staff panel and may own a login phone. */
export const staffLoginRoles: Role[] = [
  "manager",
  "operations",
  "finance",
  "courier",
  "stall",
  "service",
  "hygiene",
  "tower",
];

/** New step-2 roles have the base workspace and personal notices only. */
export const limitedStaffRoles: Role[] = ["hygiene", "tower"];

const baseWorkspaceActions = ["notices", "test-options", "switch-test"] as const;

export function isStaffLoginRole(value: unknown): value is Role {
  return typeof value === "string" && (staffLoginRoles as string[]).includes(value);
}

export function isLimitedStaffRole(role: Role) {
  return limitedStaffRoles.includes(role);
}

export function apiActionAllowed(role: Role, action: string) {
  return (
    !isLimitedStaffRole(role) ||
    (baseWorkspaceActions as readonly string[]).includes(action)
  );
}

export type OrderScope = "all" | "stall" | "customer" | "courier" | null;

/**
 * Explicit order visibility. Unknown roles get null instead of the previous
 * fallback that returned the latest 150 orders to everybody.
 */
export function orderScope(role: Role): OrderScope {
  if (role === "manager" || role === "operations" || role === "finance")
    return "all";
  if (role === "stall") return "stall";
  if (role === "customer") return "customer";
  if (role === "courier") return "courier";
  return null;
}

export function staffOtpKey(role: Role, phone: string) {
  return "staff:" + role + ":" + phone;
}

export function staffIdentityMatches(
  account: { role?: string; phone?: string; disabledAt?: string },
  role: Role,
  phone: string,
) {
  return !account.disabledAt && account.role === role && account.phone === phone;
}

export function phoneRoleTaken(
  accounts: { id: string; role?: string; phone?: string }[],
  role: Role,
  phone: string,
  exceptId: string,
) {
  return accounts.some(
    (account) =>
      account.id !== exceptId &&
      account.role === role &&
      account.phone === phone,
  );
}
