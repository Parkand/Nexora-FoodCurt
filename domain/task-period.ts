import { parts, solarDay } from "./calendar";
import { digits } from "./rules";

export function taskMonth(raw: string) {
  const match = /^(\d{4})-(\d{1,2})$/.exec(digits(raw));
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  const start = solarDay(`${year}/${month}/1`);
  const end = solarDay(`${year + Number(month === 12)}/${month === 12 ? 1 : month + 1}/1`);
  return start && end ? { start, end, year, month } : null;
}

export const currentTaskMonth = (day: string) => parts(day).slice(0, 7).replace("/", "-");
export const normalizeStaffName = (name: string) => name.normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c\u200d\u200e\u200f]+/g, "");
export const reminderInterval = 15 * 60 * 1000;
