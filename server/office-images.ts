import sharp from "sharp";
import {OFFICE_IMAGE_MAX_BYTES, OFFICE_IMAGE_MAX_COUNT} from "../domain/office";

const maxRequestBytes = OFFICE_IMAGE_MAX_COUNT * OFFICE_IMAGE_MAX_BYTES + 256 * 1024;
const tooLarge = "حجم درخواست پیوست بیش از حد مجاز است";
export type PreparedOfficeImage = {name: string; size: number; data: string};

export async function officeForm(request: Request) {
  const type = request.headers.get("content-type");
  if (!type?.toLowerCase().startsWith("multipart/form-data;") || !request.body)
    throw Error("فرم پیوست نامعتبر است");
  if (Number(request.headers.get("content-length")) > maxRequestBytes) throw Error(tooLarge);
  let total = 0;
  const bounded = request.body.pipeThrough(new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > maxRequestBytes) throw Error(tooLarge);
      controller.enqueue(chunk);
    },
  }));
  return new Response(bounded, {headers: {"content-type": type}}).formData();
}

export async function prepareOfficeImages(files: FormDataEntryValue[]) {
  if (files.length > OFFICE_IMAGE_MAX_COUNT) throw Error("حداکثر پنج تصویر برای هر نامه مجاز است");
  const prepared: PreparedOfficeImage[] = [];
  for (const file of files) {
    if (typeof file === "string" || !file.size || file.size > OFFICE_IMAGE_MAX_BYTES)
      throw Error("هر تصویر باید حداکثر پنج مگابایت و غیرخالی باشد");
    try {
      const image = sharp(Buffer.from(await file.arrayBuffer()), {limitInputPixels: 32_000_000});
      const info = await image.metadata();
      if (!info.format || !["jpeg", "png", "webp"].includes(info.format)) throw Error();
      const data = await image.rotate().resize({width: 2400, height: 2400, fit: "inside", withoutEnlargement: true}).webp({quality: 88}).toBuffer();
      const name = file.name.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 160) || "تصویر";
      prepared.push({name, size: file.size, data: data.toString("base64")});
    } catch {
      throw Error("تصویر معتبر با فرمت JPEG، PNG یا WebP انتخاب کنید");
    }
  }
  return prepared;
}
