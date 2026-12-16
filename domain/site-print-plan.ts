import type { Order } from "./types";

type PilotOrder = Pick<Order, "code" | "created" | "formal" | "hold" | "dispatch" | "tickets"> &
  Partial<Pick<Order, "kioskDeviceId" | "mode" | "total" | "fee" | "paid" | "method" | "restricted" | "noDispatch">>;
type Item = { title: string; qty: number };
type Group = { stall: string; name: string; version: number; items: Item[] };
export type SitePrintOutput = { code: string; created: string } & (
  | { kind: "kitchen"; group: Group }
  | { kind: "call-center"; groups: Group[]; mode: Order["mode"]; total: number; fee?: number; paid?: boolean }
);

export function sitePrintPlan(order: PilotOrder, names: Record<string, string>) {
  if (order.kioskDeviceId || !order.mode || order.total === undefined || !order.tickets.length) return null;
  const base = { code: order.code, created: order.created };
  const groups = order.tickets.map(ticket => ({
    stall: ticket.stall, name: Object.hasOwn(names, ticket.stall) ? names[ticket.stall] : ticket.stall,
    version: ticket.version, items: ticket.lines.map(({ title, qty }) => ({ title, qty })),
  }));
  const summary: SitePrintOutput = {
    ...base, kind: "call-center", groups, mode: order.mode, total: order.total, fee: order.fee, paid: order.paid,
  };
  const held = !order.formal || !!order.hold || order.noDispatch || order.dispatch !== "waiting" ||
    ((order.restricted || order.method === "gateway" || order.method === "transfer") && order.paid !== true);
  const kitchens = groups.map((group, index) => {
    const ticket = order.tickets[index];
    const output: SitePrintOutput = { ...base, kind: "kitchen", group };
    return { key: group.stall, output, allowed: !held && ticket.state === "cooking" && !!ticket.started };
  });
  return { summary, kitchens };
}
