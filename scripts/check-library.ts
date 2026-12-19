import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";
import { initLibrary } from "./init-library";
import { closeDb, getDb } from "../src/lib/db";
import { databaseErrorCode, library } from "../src/lib/ai/reference-memory";

async function check() {
  const db = getDb();
  if (!db) throw Error("Missing database configuration");
  const host = new URL(
    process.env.DATABASE_URL!.trim().replace(/^(['"])(.*)\1$/, "$2"),
  ).hostname;
  const endpoint = host.split(".")[0].replace(/-pooler$/, "");
  console.log(
    "[library] provider",
    host.endsWith(".neon.tech") ? "Neon" : "Postgres",
    "endpoint fingerprint",
    createHash("sha256").update(endpoint).digest("hex").slice(0, 16),
  );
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
