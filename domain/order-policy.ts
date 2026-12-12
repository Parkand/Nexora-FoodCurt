export const defaultOrderExpiryMinutes = 15;
export const maxOrderExpiryMinutes = 20160;

export function validOrderExpiryMinutes(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= maxOrderExpiryMinutes;
}

export function orderDeadline(now: string, minutes = defaultOrderExpiryMinutes): string | null {
  return minutes === 0 ? null : new Date(Date.parse(now) + minutes * 60_000).toISOString();
}

export function quoteIsOpen(deadline: string | null | undefined, now = Date.now()): boolean {
  return deadline == null || now < Date.parse(deadline);
}

export function prepMinutes(value: unknown): number | undefined {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= 1440 ? value : undefined;
}

export function ticketPreparation(
  lines: readonly { id: string; stall: string; minutes?: number }[],
  dishes?: ReadonlyMap<string, { stall: string; minutes: number }>,
) {
  const items = lines.map((line) => {
    const dish = dishes?.get(line.id);
    return prepMinutes(line.minutes) ?? (dish && dish.stall === line.stall ? prepMinutes(dish.minutes) : undefined);
  });
  return { items, total: items.length > 0 && items.every((value): value is number => value !== undefined) ? Math.max(...items) : undefined };
}
