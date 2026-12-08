import { insist } from "./rules";
export type Inputs = {
  cost: number;
  members: number;
  units: number;
  totalUnits: number;
};
export function evaluate(expression: string, inputs: Inputs) {
  insist(
    expression.length > 0 && expression.length <= 200,
    "طول فرمول نامعتبر است",
  );
  const parts = expression.match(/(?:\d+(?:\.\d+)?)|[A-Za-z]+|[()+*/-]/g) || [];
  insist(parts.join("") === expression.replace(/\s/g, ""), "نویسه نامعتبر");
  let cursor = 0;
  function atom(): number {
    const tok = parts[cursor++];
    if (tok === "(") {
      const v = sum();
      insist(parts[cursor++] === ")", "پرانتز ناقص");
      return v;
    }
    if (tok === "-") return -atom();
    if (/^\d/.test(tok || "")) return Number(tok);
    insist(Object.hasOwn(inputs, tok), "متغیر ناشناخته");
    return inputs[tok as keyof Inputs];
  }
  function product() {
    let v = atom();
    while (["*", "/"].includes(parts[cursor])) {
      const op = parts[cursor++],
        b = atom();
      insist(op !== "/" || b !== 0, "تقسیم بر صفر؛ دوره نیازمند رسیدگی است");
      v = op === "*" ? v * b : v / b;
    }
    return v;
  }
  function sum() {
    let v = product();
    while (["+", "-"].includes(parts[cursor])) {
      const op = parts[cursor++],
        b = product();
      v = op === "+" ? v + b : v - b;
    }
    return v;
  }
  const result = sum();
  insist(
    parts.length === cursor && Number.isFinite(result) && result >= 0,
    "فرمول نتیجه معتبر ندارد",
  );
  return result;
}
export function allocate(
  cost: number,
  units: Record<string, number>,
  expr: string,
) {
  insist(Number.isSafeInteger(cost) && cost >= 0, "هزینه نامعتبر");
  const ids = Object.keys(units).sort(),
    totalUnits = Object.values(units).reduce((a, b) => a + b, 0);
  insist(!cost || ids.length, "هزینه بدون عضو");
  const entries = ids.map((id) => {
    const raw = cost
      ? evaluate(expr, {
          cost,
          members: ids.length,
          units: units[id],
          totalUnits,
        })
      : 0;
    return { id, raw, share: Math.floor(raw) };
  });
  insist(
    Math.abs(entries.reduce((s, e) => s + e.raw, 0) - cost) < 0.0001,
    "جمع سهم‌ها با هزینه یکسان نیست",
  );
  const remain = cost - entries.reduce((s, e) => s + e.share, 0);
  entries
    .sort(
      (a, b) => b.raw - b.share - (a.raw - a.share) || a.id.localeCompare(b.id),
    )
    .slice(0, remain)
    .forEach((e) => e.share++);
  return Object.fromEntries(entries.map((e) => [e.id, e.share]));
}
export function netCosts(
  carry: number,
  fees: number,
  variable: number,
  standby: number,
) {
  const available = carry + fees;
  return {
    variable: Math.max(0, variable - available),
    standby: Math.max(0, standby - Math.max(0, available - variable)),
    carry: Math.max(0, available - variable - standby),
  };
}
