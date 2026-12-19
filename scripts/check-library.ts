import { sql } from "drizzle-orm";
import { initLibrary } from "./init-library";
import { closeDb, getDb } from "../src/lib/db";
import { databaseErrorCode, library } from "../src/lib/ai/reference-memory";

async function check() {
  const db = getDb();
  if (!db) throw Error("Missing database configuration");
  if (process.env.VERCEL_ENV === "production") await initLibrary(db);
  const rows = await library();
  console.log("[library] Kangaroo references", rows?.length ?? "unavailable");
  const [counts] = await db.execute(
    sql`select count(*)::int as total from training_examples where method='verified'`,
  );
  console.log("[library] Verified training examples", counts.total);
}

if (
  process.env.VERCEL_ENV === "production" ||
  process.argv.includes("--check-library")
) {
  check()
    .catch((error) =>
      console.warn("[library] database check", databaseErrorCode(error)),
    )
    .finally(closeDb);
}
