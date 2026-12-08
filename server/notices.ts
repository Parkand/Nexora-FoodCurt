import { db } from "./db";
import type { Actor } from "../domain/types";
export async function notices(user: Actor) {
  return (
    await db.query(
      "SELECT n.id,n.message,n.at,n.recipient,o.data->>\'href\' AS href FROM notices n LEFT JOIN objects o ON o.kind=\'notice-link\' AND o.id=n.id::text WHERE n.recipient=ANY($1) ORDER BY n.id DESC LIMIT 25",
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
  ).rows.map(row=>{const letter=/^(?:کارتابل اداری · |پاسخ به نامه )(NX-\d+)/.exec(row.message),code=/\b[A-F0-9]{12}\b/.exec(row.message);return {...row,href:row.href||(letter?"/office?letter="+letter[1]:row.message.includes(" | ")?"/statements":(row.recipient==="operations"?"/operations":"/kitchen")+(code?"?code="+code[0]:""))}});
}
