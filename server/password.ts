import { scryptSync, timingSafeEqual } from "node:crypto";

/**
 * Password verification for the first staff login method. Demo mode keeps its
 * empty-password shortcut for non-customer test accounts only.
 */
export function verifyPassword(
  stored: unknown,
  password: string,
  role: string,
  demo: boolean,
) {
  if (demo && !password && role !== "customer") return true;
  const [salt, digest] = String(stored ?? "").split(":");
  if (!salt || !digest) return false;
  const expected = Buffer.from(digest, "hex");
  const actual = scryptSync(password, salt, 64);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
