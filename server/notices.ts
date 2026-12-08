import { db } from "./db";
import type { Actor } from "../domain/types";
export async function notices(user: Actor) {
  return (
    await db.query(
      "SELECT id,message,at FROM notices WHERE recipient=ANY($1) ORDER BY id DESC LIMIT 25",
      [
        [
          user.id,
          ...(user.stall ? [user.stall] : []),
          ...(["operations", "manager"].includes(user.role)
            ? ["operations"]
            : []),
        ],
      ],
    )
  ).rows;
}
