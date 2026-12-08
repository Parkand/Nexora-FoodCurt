import {SolarPeriod} from "../shared/SolarField";import {periodLabel} from "@/domain/calendar";
import type { Formula } from "@/domain/types";
import { evaluate } from "@/domain/formulas";
import { number, labels } from "../shared/client";
export default function FormulaDisclosure({ formula }: { formula: Formula }) {
  const members = formula.members.length;
  const variables = { cost: 1000000, members, units: 1, totalUnits: members };
  let sample: string;
  try {
    sample = number(evaluate(formula.expression, variables)) + " تومان";
  } catch {
    sample = "این ورودی‌ها برای فرمول مناسب نیستند";
  }
  return (
    <section id={"formula-"+formula.id} className="ticket">
      <b>
        {formula.name} · {labels[formula.kind]}
      </b>
      <p>
        {formula.description ||
          "سهم هر غرفه از جای‌گذاری هزینه دوره، تعداد اعضا و واحدهای ارسال در عبارت زیر محاسبه می‌شود."}
      </p>
      <code>{formula.expression}</code>
      <p>
        مثال آموزشی: از {number(variables.cost)} تومان هزینه، با{" "}
        {number(members)} عضو و یک واحد برای هر عضو، سهم یک غرفه برابر {sample}{" "}
        است.
      </p>
      <small>
        از {periodLabel(formula.from)} · تصویب: {formula.approvedBy} · اعلام:{" "}
        {formula.published
          ? new Date(formula.published).toLocaleString("fa-IR", {
              timeZone: "Asia/Tehran",
            })
          : "—"}{" "}
        · نسخه <bdi>{formula.id}</bdi>
      </small>
    </section>
  );
}
