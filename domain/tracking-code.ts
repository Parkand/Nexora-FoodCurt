export function normalizeTrackingDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g, (digit) =>
    String(digit.charCodeAt(0) & 15),
  );
}

export function isTrackingCode(value: unknown): value is string {
  return typeof value === "string" && value.length === 4 && /^[0-9]+$/.test(value);
}

// Map a uniformly chosen rank to one of the unused codes, without retries.
export function chooseTrackingCode(existing: readonly string[], random: (max: number) => number) {
  const used = [...new Set(existing.filter(isTrackingCode))].map(Number).sort((a, b) => a - b);
  const remaining = 10_000 - used.length;
  if (!remaining) return null;
  let candidate = random(remaining);
  for (const occupied of used) {
    if (occupied > candidate) break;
    candidate += 1;
  }
  return String(candidate).padStart(4, "0");
}
