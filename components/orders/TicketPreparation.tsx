import { number } from "../shared/client";

export default function TicketPreparation({ lines, preparation, numericStep = 1 }: {
  lines: readonly { id: string; title: string }[];
  preparation: { items: (number | undefined)[]; total: number | undefined };
  numericStep?: number;
}) {
  return <div>
    <strong>زمان آماده‌سازی اقلام فاکتور</strong>
    <ul>{lines.map((line, index) => {
      const minutes = preparation.items[index];
      return <li key={line.id}>{line.title}: {minutes === undefined ? "ثبت نشده" : `${number(minutes)} دقیقه`}</li>;
    })}</ul>
    {preparation.total !== undefined ? <p>زمان آماده‌سازی فاکتور: <strong>{number(preparation.total)} دقیقه</strong> (بیشترین زمان بین اقلام)</p> : <label>
      زمان بعضی اقلام در دسترس نیست؛ زمان کل فاکتور را وارد کنید (دقیقه)
      <input name="minutes" type="number" min="1" max="1440" step={numericStep} required />
    </label>}
  </div>;
}
