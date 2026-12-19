import { createHash } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { getDb } from "../db";
import { inferArchetype } from "./competition-playbook";
import { constraints, taskSchema, type Task } from "./curriculum";
import { visualSolutionSchema, type VisualSolution } from "./visual-solver";

export const fingerprint = (prompt: string) =>
  createHash("sha256").update(prompt.trim().normalize("NFC")).digest("hex");
export function database() {
  const db = getDb();
  if (!db) throw Error("DATABASE_URL required");
  return db;
}
const entry = z.object({
  solution: visualSolutionSchema,
  method: z.enum(["verified", "reference", "consensus"]),
  task: taskSchema,
});
export async function cached(prompt: string) {
  const [row] = await database().execute(
    sql`select solution,method,task from training_examples where hash=${fingerprint(prompt)}`,
  );
  if (!row) return;
  const parsed = entry.parse(row);
  if (parsed.method === "verified") {
    const verify = constraints(parsed.task).verify;
    if (!verify) return;
    verify(parsed.solution);
  }
  if (
    parsed.task.prompt === prompt &&
    (!parsed.task.answer || parsed.task.answer === parsed.solution.finalAnswer)
  )
    return parsed;
}
export async function examplesFor(prompt: string) {
  const rows = await database().execute(
    sql`select solution,method,task from training_examples where archetype=${inferArchetype(prompt)} and hash<>${fingerprint(prompt)} and method='verified' order by created_at desc limit 2`,
  );
  return rows
    .map((r) => {
      const { task, solution } = entry.parse(r);
      return JSON.stringify({
        question: task.prompt,
        answer: solution.finalAnswer,
        steps: solution.steps.map((s) => s.stateAfterMove),
      }).slice(0, 1200);
    })
    .join("\n");
}
export async function save(
  t: Task,
  s: VisualSolution,
  method: z.infer<typeof entry>["method"],
) {
  const { task, solution } = entry.parse({ task: t, solution: s, method });
  if (method === "verified") {
    const verify = constraints(task).verify;
    if (!verify) throw Error("Missing constraint checker");
    verify(solution);
  }
  if (task.answer && task.answer !== solution.finalAnswer)
    throw Error("KEY_CONFLICT");
  const hash = fingerprint(task.prompt);
  await database().transaction(async (tx) => {
    await tx.execute(
      sql`insert into training_examples(hash,difficulty,archetype,task,solution,method) values(${hash},${task.difficulty},${inferArchetype(task.prompt)},${JSON.stringify(task)}::jsonb,${JSON.stringify(solution)}::jsonb,${method}) on conflict(hash) do update set task=excluded.task,solution=excluded.solution,method=excluded.method,difficulty=excluded.difficulty,archetype=excluded.archetype where excluded.method='verified' or (excluded.method='reference' and training_examples.method<>'verified')`,
    );
    await tx.execute(
      sql`update needs_review set resolved=true where hash=${hash}`,
    );
  });
}
export async function review(t: Task, reason: string) {
  await database().execute(
    sql`insert into needs_review(hash,task,reason) values(${fingerprint(t.prompt)},${JSON.stringify(t)}::jsonb,${reason.slice(0, 500)}) on conflict(hash) do update set failures=needs_review.failures+1,reason=excluded.reason,updated_at=now(),resolved=false`,
  );
}
