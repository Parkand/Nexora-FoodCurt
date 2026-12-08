import { db, tx, put } from "../server/db";
import { stalls, dishes, actors, settings } from "../domain/demo";
import { norm } from "../domain/rules";
async function run() {
  if (process.env.NODE_ENV === "production" || process.env.DEMO_MODE !== "1")
    throw Error("Demo disabled");
  await tx(async (client) => {
    if (
      (await client.query("SELECT 1 FROM objects WHERE kind='seed'")).rowCount
    )
      return;
    for (const stall of stalls) await put(client, "stall", stall.id, stall);
    for (const dish of dishes)
      await client.query("INSERT INTO dishes VALUES($1,$2,$3)", [
        dish.id,
        norm(dish.title),
        dish,
      ]);
    for (const user of actors)
      await client.query("INSERT INTO accounts(id,data) VALUES($1,$2)", [
        user.id,
        user,
      ]);
    await put(client, "settings", "main", settings);
    await put(client, "seed", "demo", { version: 1 });
  });
  await db.end();
}
run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
