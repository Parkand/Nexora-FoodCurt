import { db } from './db';
import { kioskOnBranch } from './kiosk-device';
import type { Actor, Order, Ticket } from '@/domain/types';
import type { PosReceipt } from '@/domain/stall-pos';

export const canPreviewOrders = (user: Actor | null): user is Actor => kioskOnBranch() && Boolean(user && (user.role === 'manager' || user.role === 'operations' || (user.role === 'stall' && user.stall)));
export async function previewStalls(user: Actor) {
  if (!canPreviewOrders(user)) return [];
  return (await db.query<{ id: string; name: string }>("SELECT id, data->>'name' AS name FROM objects WHERE kind='stall' AND ($1::text IS NULL OR id=$1) ORDER BY name, id", [user.role === 'stall' ? user.stall : null])).rows;
}

export async function loadPreview(user: Actor, stall: string, code: string, kind: 'booth'|'kitchen'|'kitchen-edit') {
  if (!canPreviewOrders(user) || (user.role === 'stall' && stall !== user.stall)) return null;
  const name = (await db.query<{ name: string }>("SELECT data->>'name' AS name FROM objects WHERE kind='stall' AND id=$1", [stall])).rows[0]?.name;
  if (!name) return null;
  if (kind === 'booth') {
    const rows = (await db.query<{ receipt: PosReceipt }>("SELECT data->'receipt' AS receipt FROM objects WHERE kind=$1 AND data->'receipt'->>'code'=$2 LIMIT 2", [`stall-pos-receipt:${stall}`, code])).rows;
    return rows.length === 1 ? { kind: 'booth' as const, name, receipt: rows[0].receipt } : null;
  }
  const order = (await db.query<{ data: Order }>("SELECT data FROM orders WHERE code=$1 AND data->'tickets' @> $2::jsonb", [code, JSON.stringify([{ stall }])])).rows[0]?.data;
  const ticket = order?.tickets.find(t => t.stall === stall);
  if (!order || !ticket) return null;
  let previous: Ticket | undefined;
  if (kind === 'kitchen-edit') {
    if (ticket.version <= 1) return { kind: 'missing-history' as const };
    // Use two adjacent, recorded order snapshots. Do not compare with an arbitrary older ticket.
    const transition = (await db.query<{ previous: Ticket }>(`
      SELECT p.value AS previous
      FROM events e
      JOIN events prev ON prev.kind=e.kind AND prev.entity=e.entity AND prev.version=e.version-1
      CROSS JOIN LATERAL jsonb_array_elements(e.data->'tickets') n(value)
      CROSS JOIN LATERAL jsonb_array_elements(prev.data->'tickets') p(value)
      WHERE e.kind='order' AND e.entity=$1 AND e.version<=$2
        AND n.value->>'stall'=$3 AND p.value->>'stall'=$3
        AND n.value->'version'=$4::jsonb AND p.value->'version'=$5::jsonb
        AND n.value->'lines'=$6::jsonb
      ORDER BY e.version DESC LIMIT 1`, [order.id, order.rev, stall, ticket.version, ticket.version-1, JSON.stringify(ticket.lines)])).rows[0];
    if (!transition) return { kind: 'missing-history' as const };
    previous = transition.previous;
  }
  return { kind: 'kitchen' as const, name, order, ticket, previous };
}
