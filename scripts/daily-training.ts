import { readFileSync } from "node:fs";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { today } from "../src/lib/daily";
import { closeDb } from "../src/lib/db";
import {
  cached,
  database,
  examplesFor,
  fingerprint,
  review,
  save,
} from "../src/lib/ai/golden";
import {
  benchmark,
  constraints,
  curriculum,
  mutations,
  taskSchema,
  type Task,
} from "../src/lib/ai/curriculum";
import { BudgetStop } from "../src/lib/ai/judge";
import type { Meter } from "../src/lib/ai/provider-router";
import { solveQuestion } from "../src/lib/ai/visual-solver";

const day = today();
const date = (d: number) => new Date(d * 86400000).toISOString().slice(0, 10);
const key = date(day);
const db = database();
const revision = fingerprint(
  [
    "visual-solver",
    "provider-router",
    "competition-playbook",
    "judge",
    "curriculum",
    "derived",
  ]
    .map((name) => readFileSync("src/lib/ai/" + name + ".ts", "utf8"))
    .join("\n"),
);
// Never let a stale deployment setting raise the daily ceiling.
const cap = Math.min(
  100_000,
  Math.floor(
    z.coerce
      .number()
      .nonnegative()
      .parse(process.env.TRAINING_BUDGET_USD ?? "0.10") * 1e6,
  ),
);
const rate = (name: string, fallback: number) =>
  z.coerce
    .number()
    .positive()
    .parse(process.env[name] ?? fallback);
function createMeter(
  db: Pick<ReturnType<typeof database>, "execute">,
  key: string,
  cap: number,
): Meter {
  return async (model, prompt, limit) => {
    const ds = model.startsWith("deepseek");
    const input = ds
      ? rate("DS_INPUT_PER_M", 0.5)
      : rate("OA_INPUT_PER_M", 0.3);
    const output = ds
      ? rate("DS_OUTPUT_PER_M", 2)
      : rate("OA_OUTPUT_PER_M", 1.2);
    const cost = (i: number, o: number) => Math.ceil(i * input + o * output);
    // Conservatively reserve UTF-8 bytes plus message framing. Keep the reservation on missing usage.
    const hold = cost(Buffer.byteLength(prompt) + 128, limit);
    const rows =
      await db.execute(sql`update training_runs set cost_micros=cost_micros+${hold},attempts=attempts+1
 where day=${key} and status='running' and cost_micros+${hold}<=${Math.floor(cap)} returning day`);
    if (!rows.length) throw new BudgetStop("Daily training budget reached");
    return async (i, o) => {
      await db.execute(sql`update training_runs set cost_micros=cost_micros+${cost(i, o) - hold},
 input_tokens=input_tokens+${i},output_tokens=output_tokens+${o} where day=${key}`);
    };
  };
}
const meter = createMeter(db, key, cap);
const stats = {
  budgetMicros: cap,
  questions: 0,
  cached: 0,
  first: 0,
  corrected: 0,
  failed: 0,
  firstRate: 0,
  correctedRate: 0,
  benchmarkCount: 0,
};
async function record(status: string) {
  const count = stats.first + stats.corrected + stats.failed;
  stats.firstRate = count ? stats.first / count : 0;
  stats.correctedRate =
    count > stats.first ? stats.corrected / (count - stats.first) : 0;
  await db.execute(
    sql`update training_runs set status=${status},report=${JSON.stringify(stats)}::jsonb where day=${key}`,
  );
}
async function run(t: Task, test = false) {
  let attempt = 0,
    reason = "";
  const policy = constraints(t);
  const context = test ? "" : await examplesFor(t.prompt);
  const solution = await solveQuestion(
    t.prompt,
    undefined,
    false,
    context,
    undefined,
    undefined,
    undefined,
    t.prompt,
    {
      ...policy,
      firstAttemptOnly: test,
      meter,
      onSuccess: (n) => {
        attempt = n;
      },
      onFailure: (r) => {
        reason = r;
      },
    },
  ).catch((error: unknown) => {
    if (error instanceof BudgetStop) throw error;
    reason ||= error instanceof Error ? error.message : "Invalid solution";
    return null;
  });
  if (test) {
    return attempt === 1;
  }
  if (solution) {
    await save(
      t,
      solution,
      policy.verify ? "verified" : t.answer ? "reference" : "consensus",
    );
    if (attempt === 1) stats.first++;
    else stats.corrected++;
  } else {
    await review(t, reason);
    stats.failed++;
  }
  return Boolean(solution);
}
async function main() {
  mutations();
  if (process.argv.includes("--check-budget")) {
    const rollback = new Error("rollback test");
    try {
      await db.transaction(async (tx) => {
        const id = "test-" + crypto.randomUUID();
        await tx.execute(
          sql`insert into training_runs(day,status) values(${id},'running')`,
        );
        const settle = await createMeter(tx, id, 100_000)(
          "deepseek-chat",
          "test",
          100,
        );
        await settle(10, 5);
        const [row] = await tx.execute(
          sql`select * from training_runs where day=${id}`,
        );
        if (
          row.input_tokens !== 10 ||
          row.output_tokens !== 5 ||
          Number(row.cost_micros) <= 0
        )
          throw Error("Usage settlement failed");
        await tx.execute(
          sql`update training_runs set cost_micros=99999 where day=${id}`,
        );
        try {
          await createMeter(tx, id, 100_000)("deepseek-chat", "test", 100);
          throw Error("Budget guard missed cap");
        } catch (error) {
          if (!(error instanceof BudgetStop)) throw error;
        }
        const [blocked] = await tx.execute(
          sql`select attempts,cost_micros from training_runs where day=${id}`,
        );
        if (blocked.attempts !== 1 || blocked.cost_micros !== 99999)
          throw Error("Rejected request changed the ledger");
        throw rollback;
      });
    } catch (error) {
      if (error !== rollback) throw error;
    }
    console.log(
      "Reservation, token settlement, budget stop and rollback OK. Daily limit in microdollars:",
      cap,
    );
    return;
  }
  if (process.argv.includes("--init")) {
    const schema = readFileSync("scripts/training.sql", "utf8");
    await db.transaction(async (tx) => {
      for (const statement of schema.split(";").filter((x) => x.trim()))
        await tx.execute(sql.raw(statement));
    });
    return;
  }
  if (!process.env.DEEPSEEK_API_KEY || !process.env.OPENAI_API_KEY)
    throw Error("Missing provider configuration");
  const claim = await db.execute(
    sql`insert into training_runs(day,status,revision) values(${key},'running',${revision}) on conflict(day) do nothing returning day`,
  );
  if (!claim.length) {
    const [existing] = await db.execute(
      sql`select status from training_runs where day=${key}`,
    );
    if (existing?.status === "budget_stop")
      throw new BudgetStop("Daily training budget reached");
    if (existing?.status === "failed")
      throw Error("Today's training failed. Inspect training_runs.");
    console.log("Already scheduled", key);
    return;
  }
  try {
    const [last] = await db.execute(
      sql`select benchmark,revision,day from training_runs where benchmark is not null and status in ('complete','budget_stop') order by day desc limit 1`,
    );
    if (
      !last ||
      last.revision !== revision ||
      String(last.day) <= date(day - 7)
    ) {
      const [week] = await db.execute(
        sql`select benchmark from training_runs where day<=${date(day - 7)} and status in ('complete','budget_stop') and benchmark is not null order by day desc limit 1`,
      );
      let score = 0;
      for (const t of benchmark) {
        if (await run(t, true)) score++;
        stats.benchmarkCount++;
        await record("running");
      }
      await db.execute(
        sql`update training_runs set benchmark=${score} where day=${key}`,
      );
      if (!score || score < Number(week?.benchmark ?? last?.benchmark ?? 0))
        throw Error("Benchmark regression: " + score + "/25");
    }
    const failed = await db.execute(
      sql`select task from needs_review where not resolved order by updated_at limit 6`,
    );
    const batch = curriculum(
      day,
      failed.map((r) => taskSchema.parse(r.task)),
    );
    for (const task of batch) {
      const hit = await cached(task.prompt);
      if (hit && hit.solution.finalAnswer === task.answer) {
        constraints(task).verify?.(hit.solution);
        stats.cached++;
      } else await run(task);
      stats.questions++;
      await record("running");
    }
    if (stats.failed === batch.length)
      throw Error("No accepted training examples");
    await record("complete");
    console.log(key, stats);
  } catch (error) {
    await record(error instanceof BudgetStop ? "budget_stop" : "failed");
    throw error;
  }
}
main()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Training failed");
    process.exitCode = error instanceof BudgetStop ? 2 : 1;
  })
  .finally(closeDb);
