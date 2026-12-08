import { randomUUID } from "node:crypto";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import sharp from "sharp";
import { insist } from "../domain/rules";
import type { Actor } from "../domain/types";
const root = () => resolve(process.env.MEDIA_PATH || ".data/media");
export async function upload(user: Actor, file: File) {
  insist(["stall","manager"].includes(user.role),"مجوز لازم است");return encodeImage(file);
}
export async function encodeImage(file:File){
  insist(
      file.size > 0 &&
      file.size <= 5 * 1024 * 1024,
    "تصویر باید کوچک‌تر از پنج مگابایت باشد",
  );
  const input = sharp(Buffer.from(await file.arrayBuffer()), {
    limitInputPixels: 16000000,
  });
  const info = await input.metadata();
  insist(
    ["jpeg", "png", "webp"].includes(info.format || ""),
    "نوع تصویر پشتیبانی نمی‌شود",
  );
  const data = await input
      .rotate()
      .resize({
        width: 1000,
        height: 1000,
        fit: "inside",
        withoutEnlargement: true,
      })
      .webp({ quality: 84 })
      .toBuffer(),
    id = randomUUID();
  await mkdir(root(), { recursive: true });
  await writeFile(resolve(root(), id + ".webp"), data, { flag: "wx" });
  return "/api/media/" + id;
}
export async function media(id: string) {
  insist(/^[a-f0-9-]{36}$/.test(id), "شناسه تصویر نامعتبر");
  return readFile(resolve(root(), id + ".webp"));
}
