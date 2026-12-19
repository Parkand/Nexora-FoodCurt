export type LogLevel = "info" | "warn" | "error";

function cleanFields(fields: Record<string, unknown>) {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined) continue;
    if (
      typeof value === "string" ||
      typeof value === "number" ||
      typeof value === "boolean" ||
      value === null
    ) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export function logEvent(
  level: LogLevel,
  event: string,
  fields: Record<string, unknown> = {},
) {
  const record = {
    ...cleanFields(fields),
    at: new Date().toISOString(),
    level,
    event,
  };
  const line = JSON.stringify(record);
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export function errorName(error: unknown) {
  return error instanceof Error && error.name ? error.name : "Error";
}
