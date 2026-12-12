import { insist } from "../domain/rules";

export function smsConfig() {
  const token = process.env.SMS_TOKEN?.trim();
  const sender = process.env.SMS_SENDER?.trim() || undefined;
  let endpoint: URL | undefined;
  try {
    const candidate = new URL(process.env.SMS_ENDPOINT?.trim() ?? "");
    if (candidate.protocol === "https:" && !candidate.username && !candidate.password && !candidate.hash) endpoint = candidate;
  } catch { /* Invalid config stays disabled. */ }
  return { endpoint, token, sender };
}

export function smsStatus() {
  const { endpoint, token, sender } = smsConfig();
  return { configured: Boolean(endpoint && token), provider: endpoint?.hostname ?? "", sender: sender ?? "" };
}

export async function sendSms(to: string, message: string, fetcher: typeof fetch = fetch) {
  const { endpoint, token, sender } = smsConfig();
  insist(endpoint && token, "سرویس پیامک فعال نیست");
  const result = await fetcher(endpoint, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ to, message, ...(sender ? { from: sender } : {}) }),
    redirect: "error", signal: AbortSignal.timeout(5000), cache: "no-store",
  }).catch(() => null);
  insist(result?.ok, "ارائه‌دهنده درخواست پیامک را تأیید نکرد");
}
