import {notify} from "../server/notify";
import { windowsPrintTick } from "../server/windows-print";
import { central, pushOnce } from "../server/sync";
import { tx } from "../server/db";
import { touchWorkerHeartbeat } from "../server/runtime-health";
import { errorName, logEvent } from "../server/log";
import { listStalls } from "../server/stalls";
import { readSettings } from "../server/settings";
import type { Order, Stall } from "../domain/types";
async function tick() {
  await tx(async (client) => {
    if (
      !(await client.query("SELECT pg_try_advisory_xact_lock(472919) AS ok"))
        .rows[0].ok
    )
      return;
    const config = await readSettings(client);
    if (!config) return;
    const stalls = await listStalls(client);
    const rows = await client.query(
      "SELECT data FROM orders WHERE data->>'dispatch'='waiting' AND data->>'hold'=''",
    );
    for (const { data } of rows.rows) {
      const order = data as Order;
      for (const ticket of order.tickets.filter(
        (t) => t.state === "review" || (order.formal && t.state === "accepted"),
      )) {
        const key = [order.id, ticket.stall, ticket.version, ticket.state].join(
          ":",
        );
        const last = (
          await client.query("SELECT * FROM reminders WHERE id=$1", [key])
        ).rows[0];
        const count = (last?.attempt || 0) + 1;
        if (
          count > config.tries + config.sms + 1 ||
          Date.now() - Date.parse(last?.at || order.created) <
            config.seconds * 1000
        )
          continue;
        const message = "فیش " + order.code + " نیازمند اقدام غرفه است";
        await client.query(
          "INSERT INTO reminders VALUES($1,$2,now()) ON CONFLICT(id) DO UPDATE SET attempt=excluded.attempt,at=excluded.at",
          [key, count],
        );
        await notify(client,count > config.tries + config.sms ? "operations" : ticket.stall,message,(count > config.tries + config.sms ? "/operations" : "/kitchen")+"?code="+order.code);
        if (count > config.tries && count <= config.tries + config.sms) {
          const phone = stalls.find((s) => s.id === ticket.stall)?.phone;
          const endpoint = process.env.SMS_ENDPOINT;
          if (
            phone &&
            endpoint?.startsWith("https://") &&
            process.env.SMS_TOKEN
          ) {
            const response = await fetch(endpoint, {
              method: "POST",
              body: JSON.stringify({ to: phone, message }),
              headers: {
                authorization: "Bearer " + process.env.SMS_TOKEN,
                "content-type": "application/json",
                "idempotency-key": key + ":" + count,
              },
              signal: AbortSignal.timeout(5000),
            });
            if (!response.ok) throw Error("SMS failed");
          } else
            await notify(client,"operations","پیامک ارسال نشد؛ شماره یا سرویس تنظیم نشده است","/operations?code="+order.code);
        }
      }
    }
  });
}
let retry = 5000;
async function sync() {
  try {
    await pushOnce();
    retry = 5000;
  } catch {
    retry = Math.min(60000, retry * 2);
  }
  setTimeout(sync, retry);
}
if (!central()) void sync();
async function loop() {
  try {
    await touchWorkerHeartbeat({ central: central(), pid: process.pid });
    if (!central()) await tick();
  } catch (error) {
    logEvent("error", "worker_loop_failed", { errorName: errorName(error) });
  }
  setTimeout(loop, 5000);
}
void loop();
async function printLoop(){
  try { await windowsPrintTick(); }
  catch (error) { logEvent('error','worker_print_failed',{errorName:errorName(error)}); }
  setTimeout(printLoop,1500);
}
if (!central() && process.platform==='win32') void printLoop();
