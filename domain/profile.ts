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
  optional?: true;
};

type ProfileInput = Pick<
  Actor,
  "role" | "name" | "firstName" | "lastName" | "phone"
>;

const mobilePattern = /^09\d{9}$/;

// Only the server's authenticated demo session marks the current request's actor.
// Account JSON and ordinary sessions cannot carry or persist the exemption.
const localDemoProfiles = new WeakSet<ProfileInput>();
export function markLocalDemoProfile(user: ProfileInput) {
  localDemoProfiles.add(user);
}

/** Ordinary staff completion is derived from current account data. */
export function profileState(user: ProfileInput): ProfileState {
  if (user.role === "customer")
    return {
      complete: true,
      isStaff: false,
      phoneRegistered: Boolean(user.phone),
      missing: [],
    };

  if (localDemoProfiles.has(user))
    return {
      complete: true,
      isStaff: true,
      phoneRegistered: mobilePattern.test(String(user.phone ?? "").trim()),
      missing: [],
      optional: true,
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
