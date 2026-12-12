import { randomUUID } from "node:crypto";
import type { Actor, Stall, Dish, Settings } from "../domain/types";
import { isDeliveryPoint } from "../domain/types";
import { canDecide, insist, norm, mobile } from "../domain/rules";
import { db, event, put, tx } from "./db";
import { isDeliveryTariff } from "./delivery-quote";
import { registryAction } from "./registry";
import { dishImages, isDishImage, validDishImages } from "../domain/dish-images";
export async function manage(user: Actor, b: Record<string, unknown>) {
  return tx(async (client) => {
    const action = String(b.action),
      id = String(b.id),
      reason = String(b.reason || "").trim();
    if (action.startsWith("registry:")) {
      await registryAction(client, user, b);
    } else if(action==="stall-logo"){
      insist(user.role==="manager"||user.role==="stall"&&user.stall===id,"مجوز تغییر لوگو ندارید");
      const stall=(await client.query("SELECT data FROM objects WHERE kind='stall' AND id=$1 FOR UPDATE",[id])).rows[0]?.data as Stall;
      insist(stall&&!stall.archivedAt&&typeof b.logo==="string"&&(!b.logo||/^\/api\/media\/[a-f0-9-]{36}$/.test(b.logo)),"غرفه یا تصویر نامعتبر");
      stall.logo=b.logo;stall.profileVersion=(stall.profileVersion||0)+1;await put(client,"stall",id,stall);
    } else if (action === "delegate") {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      const result = await client.query(
        "UPDATE accounts SET data=jsonb_set(data,'{decide}',$1::jsonb) WHERE id=$2 AND data->>'role'='operations'",
        [JSON.stringify(!!b.enabled), id],
      );
      insist(result.rowCount, "اپراتور یافت نشد");
    } else if (action === "transfer-card") {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      insist(typeof b.value === "string" && /^\d{16}$/.test(b.value), "شماره کارت باید ۱۶ رقم باشد");
      await put(client, "transfer-card", "main", {number: b.value});
    } else if (action === "delivery-tariff") {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      const value = b.value;
      insist(isDeliveryTariff(value), "نرخ کیلومتری یا سقف ارسال معتبر نیست");
      await put(client, "delivery-tariff", "main", {rate: value.rate, maxKm: value.maxKm});
    } else if (action === "foodcourt-origin") {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      const point = b.value;
      insist(isDeliveryPoint(point), "مختصات مبدأ معتبر نیست");
      await put(client, "foodcourt-origin", "main", {lat: point.lat, lng: point.lng});
    } else if (action === "settings") {
      insist(user.role === "manager", "فقط مدیر مجاز است");
      const value = b.value as Settings;
      insist(
        value &&
          [
            value.seconds,
            value.tries,
            value.sms,
            value.threshold,
            value.capacity,
          ].every(Number.isInteger) &&
          value.seconds >= 5 &&
          value.tries > 0 &&
          value.sms >= 0 &&
          value.threshold >= 1 &&
          value.threshold <= 5 &&
          value.capacity > 0 &&
          value.zones.every(
            (z) => z.name && Number.isSafeInteger(z.fee) && z.fee >= 0,
          ),
        "تنظیمات نامعتبر",
      );
      await put(client, "settings", "main", value);
    } else if (action === "dish") {
      insist(
        user.role === "manager" || user.role === "stall",
        "مجوز منو لازم است",
      );
      const dish = b.value as Dish,
        old = (
          await client.query("SELECT data FROM dishes WHERE id=$1 FOR UPDATE", [
            dish.id,
          ])
        ).rows[0]?.data;
      const owner=(await client.query("SELECT data FROM objects WHERE kind='stall' AND id=$1 FOR SHARE",[dish.stall])).rows[0]?.data;
      insist(owner&&!owner.archivedAt&&(!old||old.stall===dish.stall),"غرفه معتبر نیست یا بایگانی شده است");
      insist(
        (user.role === "manager" ||
          (dish.stall === user.stall && (!old || old.stall === user.stall))) &&
          dish.title &&
          Number.isInteger(dish.price) &&
          dish.price > 0 &&
          Number.isInteger(dish.minutes) &&
          dish.minutes > 0 &&
          isDishImage(dish.image) &&
          (dish.images === undefined || (validDishImages(dish.images) && dish.images[0] === dish.image)),
        "مشخصات غذا نامعتبر",
      );
      if (dish.images === undefined && old) dish.images = dishImages({ image: dish.image, images: dishImages(old).slice(1) });
      await client.query(
        "INSERT INTO dishes VALUES($1,$2,$3) ON CONFLICT(id) DO UPDATE SET normalized=excluded.normalized,data=excluded.data",
        [dish.id, norm(dish.title), dish],
      );
    } else if (action === "restriction") {
      insist(canDecide(user) && reason, "علت تصمیم لازم است");
      await put(client, "restriction", mobile(id), {
        active: !!b.enabled,
        reason,
        by: user.name,
      });
    } else {
      insist(canDecide(user) && reason, "مجوز و علت تصمیم لازم است");
      const stall = (
        await client.query(
          "SELECT data FROM objects WHERE kind='stall' AND id=$1 FOR UPDATE",
          [id],
        )
      ).rows[0]?.data as Stall;
      insist(stall && !stall.archivedAt, "غرفه یافت نشد یا بایگانی شده است");
      const note: Stall["notes"][number] = {
        at: new Date().toISOString(),
        by: user.name,
        reason,
      };
      if (action === "rate") {
        const score = Number(b.score);
        insist(
          Number.isInteger(score) && score >= 1 && score <= 5,
          "امتیاز نامعتبر",
        );
        note.score = score;
        const loss = Number(b.loss || 0);
        insist(Number.isSafeInteger(loss) && loss >= 0, "خسارت نامعتبر");
        note.loss = loss;
      } else if (action === "suspend") {
        const hours = Number(b.hours);
        insist(hours > 0 && hours <= 8760, "ساعت نامعتبر");
        stall.until = new Date(Date.now() + hours * 3600000).toISOString();
      } else if (action === "pardon") {
        delete stall.until;
      } else if (action === "member") {
        insist(user.role === "manager", "فقط مدیر");
        const now = new Date().toISOString();
        for (const membership of stall.members)
          if (!membership.end) membership.end = now;
        stall.members.push({
          start: now,
          end: null,
          call: !!b.call,
          delivery: !!b.delivery,
        });
        stall.phone = b.phone ? mobile(String(b.phone)) : "";
      } else throw Error("اقدام ناشناخته");
      stall.notes.push(note);
      await put(client, "stall", id, stall);
    }
    await event(client, "decision", randomUUID(), 1, {
      at: new Date().toISOString(),
      by: user.id,
      ...b,
    });
    return { ok: true };
  });
}
