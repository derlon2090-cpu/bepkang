import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { getDb } from "../src/lib/db";

export async function initLibrary(db: NonNullable<ReturnType<typeof getDb>>) {
  const schema = readFileSync("scripts/training.sql", "utf8");
  await db.transaction(async (tx) => {
    await tx.execute(sql`select pg_advisory_xact_lock(58321891)`);
    for (const statement of schema.split(";").filter((x) => x.trim()))
      await tx.execute(sql.raw(statement));
  });
}
