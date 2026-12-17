import test from "node:test";
import assert from "node:assert/strict";
import { defaultDishImage, dishImages, validDishImages } from "../domain/dish-images";
import { receiptStatusReason, validReceiptRating } from "../domain/receipt-review";
import { currentTaskMonth, normalizeStaffName, taskMonth } from "../domain/task-period";
import type { Order } from "../domain/types";
import { sendSms, smsStatus } from "../server/sms";

test("Persian months use exclusive next month and normalize staff names", () => {
  assert.deepEqual(taskMonth("۱۴۰۴-۱۲"), {year:1404, month:12, start:"2026-02-20", end:"2026-03-21"});
  assert.equal(currentTaskMonth("2026-03-21"), "1405-01");
  assert.equal(taskMonth("1404-13"), null);
  assert.equal(normalizeStaffName("علي‌ كريمي"), "علیکریمی");
});
test("legacy cover remains first and duplicate, external or oversized galleries are rejected", () => {
  assert.deepEqual(dishImages({image:defaultDishImage}), [defaultDishImage]);
  const images = [defaultDishImage, ...[1,2,3,4].map(i => `/images/meal-${i}.png`)];
  assert.equal(validDishImages(images), true);
  assert.equal(validDishImages([...images,"/images/extra.png"]), false);
  assert.equal(validDishImages([defaultDishImage, defaultDishImage]), false);
  assert.equal(validDishImages(["https://example.invalid/p.png"]), false);
});
test("receipt reasons distinguish delivery and legacy cancellations, ratings are whole stars", () => {
  const created = "2026-02-01T12:00:00Z";
  const order: Order = {
    id:"sample", code:"A1", token:"sample", customer:"مشتری", phone:"", address:"", zone:"",
    mode:"pickup", created, rev:2, method:"cashier", paid:false, paidAmount:0, formal:false,
    restricted:false, quoteUntil:null, fee:0, total:0, tickets:[], hold:"", dispatch:"cancelled",
    audit:[{action:"cancel",note:"آزمایشی",at:created,by:"manager"}],
  };
  assert.equal(receiptStatusReason(order), "آزمایشی");
  assert.equal(receiptStatusReason({...order, dispatch:"delivered"}), "");
  assert.deepEqual([0,1,3.5,5,6,"5"].map(validReceiptRating), [false,true,false,true,false,false]);
});
test("SMS transport uses HTTPS, rejects redirects, and never exposes token in status", async () => {
  const keys = ["SMS_ENDPOINT", "SMS_TOKEN", "SMS_SENDER"] as const;
  const before = keys.map(key => process.env[key]);
  try {
    process.env.SMS_ENDPOINT = "https://sms.example.invalid/send";
    process.env.SMS_TOKEN = "mock-token";
    process.env.SMS_SENDER = "3000";
    assert.deepEqual(smsStatus(), {configured:true, provider:"sms.example.invalid", sender:"3000"});
    await sendSms("mock-recipient", "mock-message", async (url, init) => {
      assert.equal(String(url), process.env.SMS_ENDPOINT);
      assert.equal(init?.redirect, "error");
      assert.deepEqual(JSON.parse(String(init?.body)), {to:"mock-recipient", message:"mock-message", from:"3000"});
      return new Response(null, {status:204});
    });
    await assert.rejects(sendSms("mock-recipient", "", async () => new Response(null, {status:503})));
    process.env.SMS_ENDPOINT = "http://sms.example.invalid";
    assert.equal(smsStatus().configured, false);
  } finally {
    keys.forEach((key, i) => { if (before[i] === undefined) delete process.env[key]; else process.env[key] = before[i]; });
  }
});
