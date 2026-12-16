export const personRoles = {
  prep: "آماده‌ساز", assistant: "کمک‌آشپز", cook: "آشپز", packing: "مسئول بسته‌بندی", other: "سایر", cashier: "صندوقدار",
} as const;
export type PersonRole = keyof typeof personRoles;
export type StaffRole = Exclude<PersonRole, "cashier">;
export type StaffPerson = { id: string; name: string; role: StaffRole };
export const staffRoles = (Object.keys(personRoles) as PersonRole[]).filter((role): role is StaffRole => role !== "cashier");
export const cashierPrefix = "pos-";
export const cashierUsernamePattern = String.raw`[a-z0-9][a-z0-9._\x2d]{2,39}`;
export const cashierPasswordMin = 12;
export async function staffRequest<T>(action: string, data?: unknown): Promise<T> {
  const response = await fetch("/api/stall-pos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, data }) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? "عملیات انجام نشد");
  return result;
}
