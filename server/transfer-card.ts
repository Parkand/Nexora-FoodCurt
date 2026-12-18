import {db, type Conn} from "./db";
export async function readTransferCard() {
  const value: unknown = (await db.query("SELECT number FROM transfer_cards WHERE id='main'")).rows[0]?.number;
  return typeof value === "string" && /^\d{16}$/.test(value) ? value : process.env.NEXORA_TRANSFER_CARD?.trim() ?? "";
}
export async function saveTransferCard(client: Pick<Conn, "query">, number: string) {
  await client.query(
    "INSERT INTO transfer_cards(id, number) VALUES('main', $1) ON CONFLICT (id) DO UPDATE SET number=EXCLUDED.number",
    [number],
  );
}
