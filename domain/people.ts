import type { Role } from "./types";

export const peopleRoles = [
  { role: "operations", label: "اپراتور و کاربر کال‌سنتر" },
  { role: "courier", label: "پیک" },
  { role: "service", label: "سالندار و خدمات" },
  { role: "hygiene", label: "مسئول بهداشت" },
  { role: "finance", label: "مدیر مالی" },
  { role: "tower", label: "مدیر برج" },
] as const satisfies readonly { role: Role; label: string }[];

export type PeopleRole = (typeof peopleRoles)[number]["role"];
export function isPeopleRole(value: unknown): value is PeopleRole {
  return peopleRoles.some(({ role }) => role === value);
}

export type PersonRow = {
  id: string;
  name: string;
  role: PeopleRole;
  phone: string;
  avatar?: string;
  inactive: boolean;
  profileComplete: boolean;
  editable: boolean;
};

export type PersonState = { message: string; ok: boolean };
