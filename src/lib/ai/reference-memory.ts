import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { referenceExamples } from "@/lib/db/schema";
import { embedWithOpenAI } from "./provider-router";

export async function embedText(text: string) {
  if (process.env.OPENAI_API_KEY) return embedWithOpenAI(text);
  return null;
}

export async function library() {
  const db = getDb();
  if (!db) return null;
  try {
    return await db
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
  } catch {
    return null;
  }
}
