import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { referenceExamples } from "@/lib/db/schema";
import { embedWithOpenAI } from "./provider-router";

export async function embedText(text: string) {
  if (process.env.OPENAI_API_KEY) return embedWithOpenAI(text);
  return null;
}

async function readLibrary(db: NonNullable<ReturnType<typeof getDb>>) {
  const references = await db
    .select({
      id: referenceExamples.id,
      pattern: referenceExamples.puzzlePatternDescription,
      strategy: referenceExamples.solvingStrategy,
      source: referenceExamples.sourceType,
      answer: sql<
        string | null
      >`coalesce(${referenceExamples.verifiedStepsJson}->>'finalAnswer',${referenceExamples.verifiedStepsJson}->'metadata'->>'answerKey')`,
      file: sql<
        string | null
      >`${referenceExamples.verifiedStepsJson}->'metadata'->>'sourceFile'`,
    })
    .from(referenceExamples)
    .where(eq(referenceExamples.competition, "KANGAROO"));
  const examples = await db.execute<{
    id: string;
    pattern: string;
    strategy: string;
  }>(sql`
    select hash as id,task->>'prompt' as pattern,solution->>'verificationExplanation' as strategy
    from training_examples where method='verified' order by created_at desc limit 100`);
  return [
    ...references,
    ...examples.map((row) => ({
      ...row,
      source: "TRAINING_VERIFIED",
      answer: null,
      file: "تمرين متحقّق · " + row.id.slice(0, 8),
    })),
  ];
}

export function databaseErrorCode(error: unknown) {
  const e = error as { code?: unknown; cause?: { code?: unknown } } | null;
  const code = String(e?.cause?.code ?? e?.code ?? "UNKNOWN");
  return /^[A-Z0-9_]{3,36}$/.test(code) ? code : "UNKNOWN";
}

export async function library() {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const db = getDb();
      if (!db) {
        console.warn("[library] DATABASE_URL missing");
        return null;
      }
      return await readLibrary(db);
    } catch (error) {
      const code = databaseErrorCode(error);
      console.warn("[library] read failed", code);
      if (
        attempt ||
        !/^(08|57P|ECONN|ETIMEDOUT|EAI_AGAIN|CONNECT_TIMEOUT|CONNECTION_|ERR_SOCKET)/.test(
          code,
        )
      )
        break;
      await new Promise((resolve) => setTimeout(resolve, 350));
    }
  }
  return null;
}
