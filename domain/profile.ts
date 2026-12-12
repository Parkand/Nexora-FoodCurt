import type { Actor } from "./types";

export const profileFieldLabels = {
  firstName: "نام",
  lastName: "نام خانوادگی",
  phone: "شمارهٔ موبایل ورود",
  name: "نام غرفه",
} as const;

export type ProfileField = keyof typeof profileFieldLabels;

export type ProfileState = {
  complete: boolean;
  isStaff: boolean;
  phoneRegistered: boolean;
  missing: ProfileField[];
};

type ProfileInput = Pick<
  Actor,
  "role" | "name" | "firstName" | "lastName" | "phone"
>;

const mobilePattern = /^09\d{9}$/;

/**
 * Completion is always derived from the current account data, never from a
 * session flag. An existing session is therefore locked on its next request.
 */
export function profileState(user: ProfileInput): ProfileState {
  if (user.role === "customer")
    return {
      complete: true,
      isStaff: false,
      phoneRegistered: Boolean(user.phone),
      missing: [],
    };

  const missing: ProfileField[] = [];
  if (!String(user.firstName ?? "").trim()) missing.push("firstName");
  if (!String(user.lastName ?? "").trim()) missing.push("lastName");
  if (!mobilePattern.test(String(user.phone ?? "").trim()))
    missing.push("phone");
  if (user.role === "stall" && !String(user.name ?? "").trim())
    missing.push("name");

  return {
    complete: missing.length === 0,
    isStaff: true,
    phoneRegistered: mobilePattern.test(String(user.phone ?? "").trim()),
    missing,
  };
}

export function profileGate(user: ProfileInput) {
  return profileState(user).complete ? null : "/profile?required=1";
}
