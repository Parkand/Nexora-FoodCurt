import {db} from "./db";
export async function readTransferCard() {
  const value: unknown = (await db.query("SELECT data FROM objects WHERE kind=$1 AND id=$2", ["transfer-card", "main"])).rows[0]?.data?.number;
  return typeof value === "string" && /^\d{16}$/.test(value) ? value : process.env.NEXORA_TRANSFER_CARD?.trim() ?? "";
}
