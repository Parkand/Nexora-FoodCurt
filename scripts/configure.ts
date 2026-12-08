import { readFileSync } from "node:fs";
import { tx, put, db } from "../server/db";
import type { Stall, Settings } from "../domain/types";
import { insist, mobile } from "../domain/rules";
async function configure() {
  const path = process.argv[2];
  insist(path, "مسیر فایل تنظیم اولیه لازم است");
  const input = JSON.parse(readFileSync(path, "utf8")) as {
    stalls: Stall[];
    settings: Settings;
  };
  insist(
    input.stalls.length &&
      input.settings.zones.every(
        (zone) => zone.name && Number.isSafeInteger(zone.fee) && zone.fee >= 0,
      ),
    "تعرفه نامعتبر",
  );
  await tx(async (client) => {
    insist(
      !(await client.query("SELECT 1 FROM objects WHERE kind='stall' LIMIT 1"))
        .rowCount,
      "راه‌اندازی اولیه فقط در پایگاه خالی مجاز است",
    );
    for (const stall of input.stalls) {
      insist(stall.id && stall.name && stall.members.length, "غرفه نامعتبر");
      await put(client, "stall", stall.id, {
        ...stall,
        phone: stall.phone ? mobile(stall.phone) : "",
        notes: [],
      });
    }
    await put(client, "settings", "main", input.settings);
  });
  await db.end();
}
configure().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
