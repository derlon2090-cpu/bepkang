import dotenv from "dotenv";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";
dotenv.config({ path: ".env.local" });

let connection: ReturnType<typeof postgres> | undefined;
let database: ReturnType<typeof drizzle<typeof schema>> | undefined;

/** Returns null locally until DATABASE_URL is configured; callers must keep their feature usable. */
export function getDb() {
  const url = process.env.DATABASE_URL?.trim()
    .replace(/^(['"])(.*)\1$/, "$2")
    .trim();
  if (!url) return null;
  if (!database) {
    connection = postgres(url, {
      prepare: false,
      max: 3,
      connect_timeout: 10,
      idle_timeout: 10,
    });
    database = drizzle(connection, { schema });
  }
  return database;
}

export async function closeDb() {
  await connection?.end();
  connection = undefined;
  database = undefined;
}
