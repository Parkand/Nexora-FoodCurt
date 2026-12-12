import type { Actor } from "./types";

const loopback = /^(?:localhost|127\.0\.0\.1|\[::1\])(?::[0-9]{1,5})?$/i;

export function localDemoSwitchAllowed(demo: boolean, hosts: {
  host: string | null;
  forwardedHost?: string | null;
  urlHost?: string;
}) {
  return demo && loopback.test(hosts.host ?? "") &&
    (hosts.forwardedHost == null || loopback.test(hosts.forwardedHost)) &&
    (hosts.urlHost === undefined || loopback.test(hosts.urlHost));
}

export function demoAccountMatches(target: Actor, stored?: Actor) {
  return stored?.id === target.id && stored.role === target.role &&
    stored.stall === target.stall &&
    (target.role !== "customer" || stored.phone === target.phone);
}
