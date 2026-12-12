import { randomBytes, scryptSync } from "node:crypto";
import { db } from "../server/db";
async function provision() {
  const [id, name, role, stall] = process.argv.slice(2),
    password = process.env.NEW_ACCOUNT_PASSWORD;
  if (
    !id ||
    !name ||
    !["manager", "operations", "finance", "courier", "stall", "hygiene", "tower"].includes(role) ||
    (role === "stall" && !stall) ||
    !password ||
    password.length < 14
  )
    throw Error(
      "Provide id name role [stall], and NEW_ACCOUNT_PASSWORD of at least 14 characters",
    );
  const salt = randomBytes(16).toString("hex");
  await db.query(
    "INSERT INTO accounts(id,data,password_hash) VALUES($1,$2,$3)",
    [
      id,
      { id, name, role, stall },
      salt + ":" + scryptSync(password, salt, 64).toString("hex"),
    ],
  );
  await db.end();
}
provision().catch(() => {
  console.error(
    "Provisioning failed; check inputs, duplicate id or connection",
  );
  process.exit(1);
});
