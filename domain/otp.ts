import { createHash } from "node:crypto";
import { isStaffLoginRole, staffOtpKey } from "./access";
import type { Role } from "./types";

export type OtpScope = { kind: "customer" } | { kind: "staff"; role: Role };

export type StoredOtp = {
  digest: string;
  until: number;
  scope?: "customer" | "staff";
  role?: Role;
  /** Staff codes are bound to the account that owned phone + role at issue time. */
  accountId?: string;
};

export function parseOtpScope(scope: unknown, role: unknown): OtpScope {
  if (scope !== "staff") return { kind: "customer" };
  if (!isStaffLoginRole(role)) throw Error("نقش همکار معتبر نیست");
  return { kind: "staff", role };
}

/** Customer codes keep their old phone-only key; staff codes are role-bound. */
export function otpStorageKey(scope: OtpScope, phone: string) {
  return scope.kind === "customer" ? phone : staffOtpKey(scope.role, phone);
}

export function otpDigest(key: string, code: string) {
  return createHash("sha256").update(key + code).digest("hex");
}

export function otpRecord(
  scope: OtpScope,
  key: string,
  code: string,
  now = Date.now(),
  accountId?: string,
): StoredOtp {
  return {
    digest: otpDigest(key, code),
    until: now + 120000,
    scope: scope.kind,
    ...(scope.kind === "staff"
      ? { role: scope.role, ...(accountId ? { accountId } : {}) }
      : {}),
  };
}

export function otpValid(
  stored: StoredOtp | undefined,
  scope: OtpScope,
  key: string,
  code: string,
  now = Date.now(),
  accountId?: string,
) {
  if (!stored || stored.until <= now) return false;
  if ((stored.scope ?? "customer") !== scope.kind) return false;
  if (scope.kind === "staff") {
    if (stored.role !== scope.role) return false;
    if (!stored.accountId || !accountId || stored.accountId !== accountId)
      return false;
  }
  return stored.digest === otpDigest(key, code);
}
