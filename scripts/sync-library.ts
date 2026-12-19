import { createPrivateKey, sign } from "node:crypto";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { closeDb } from "../src/lib/db";
import { database } from "../src/lib/ai/golden";
import { derivedTask } from "../src/lib/ai/derived";
import { taskSchema } from "../src/lib/ai/curriculum";
import { visualSolutionSchema } from "../src/lib/ai/visual-solver";

async function sync() {
  const key = process.env.TRAINING_SIGNING_KEY;
  if (!key) throw Error("Training signing key is not configured");
  const privateKey = createPrivateKey({
    key: Buffer.from(key, "base64"),
    format: "der",
    type: "pkcs8",
  });
  const rows = await database()
    .execute(sql`select task,solution from training_examples
 where method='verified' and (task ? 'grid' or task ? 'skill') order by created_at desc limit 30`);
  const examples = z
    .array(z.object({ task: taskSchema, solution: visualSolutionSchema }))
    .parse([...rows])
    .filter(
      ({ task }) =>
        task.answer && derivedTask(task.prompt)?.answer === task.answer,
    );
  const body = JSON.stringify({ issued: Date.now(), examples });
  const signature = sign(null, Buffer.from(body), privateKey).toString(
    "base64",
  );
  const response = await fetch("https://bepkang.vercel.app/api/training/sync", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(60000),
    headers: {
      "content-type": "application/json",
      "x-training-signature": signature,
    },
    body,
  });
  if (!response.ok) throw Error("Training sync HTTP " + response.status);
  const report = z
    .object({
      accepted: z.literal(examples.length),
      inserted: z.number(),
      library: z.number(),
    })
    .parse(await response.json());
  console.log("Production library", report);
}
sync()
  .catch((error) => {
    console.error(error instanceof Error ? error.message : "Sync error");
    process.exitCode = 1;
  })
  .finally(closeDb);
