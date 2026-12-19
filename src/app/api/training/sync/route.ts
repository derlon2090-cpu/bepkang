import { createPublicKey, verify } from "node:crypto";
import { z } from "zod";
import { sql } from "drizzle-orm";
import { constraints, taskSchema } from "@/lib/ai/curriculum";
import { derivedTask } from "@/lib/ai/derived";
import { database, fingerprint } from "@/lib/ai/golden";
import { inferArchetype } from "@/lib/ai/competition-playbook";
import { visualSolutionSchema } from "@/lib/ai/visual-solver";
import { judge } from "@/lib/ai/judge";
import { library } from "@/lib/ai/reference-memory";

const payload = z.object({
  issued: z.number().int(),
  examples: z
    .array(z.object({ task: taskSchema, solution: visualSolutionSchema }))
    .max(30),
});

export async function POST(request: Request) {
  const key = process.env.TRAINING_VERIFY_KEY?.trim();
  const signature = request.headers.get("x-training-signature");
  if (!key || !signature) return new Response(null, { status: 403 });
  if (Number(request.headers.get("content-length")) > 750000)
    return new Response(null, { status: 413 });
  const body = await request.text();
  if (Buffer.byteLength(body) > 750000)
    return new Response(null, { status: 413 });
  const publicKey = createPublicKey({
    key: Buffer.from(key, "base64"),
    format: "der",
    type: "spki",
  });
  if (
    !verify(
      null,
      Buffer.from(body),
      publicKey,
      Buffer.from(signature, "base64"),
    )
  )
    return new Response(null, { status: 403 });
  let data: unknown;
  try {
    data = JSON.parse(body);
  } catch {
    return new Response(null, { status: 400 });
  }
  const parsed = payload.safeParse(data);
  if (!parsed.success || Math.abs(Date.now() - parsed.data.issued) > 300000)
    return new Response(null, { status: 400 });
  const accepted: z.infer<typeof payload>["examples"] = [];
  for (const { task, solution } of parsed.data.examples) {
    const derived = derivedTask(task.prompt);
    if (!derived || derived.answer !== task.answer)
      return new Response(null, { status: 422 });
    const checked = await judge(
      task.prompt,
      { ...constraints(derived), firstAttemptOnly: true },
      async () => solution,
    ).catch(() => null);
    if (!checked) return new Response(null, { status: 422 });
    accepted.push({
      task: { ...derived, difficulty: task.difficulty },
      solution: checked,
    });
  }
  const inserted = await database().transaction(async (tx) => {
    let total = 0;
    for (const { task, solution } of accepted) {
      const rows =
        await tx.execute(sql`insert into training_examples(hash,difficulty,archetype,task,solution,method)
       values(${fingerprint(task.prompt)},${task.difficulty},${inferArchetype(task.prompt)},${JSON.stringify(task)}::jsonb,${JSON.stringify(solution)}::jsonb,'verified')
       on conflict(hash) do nothing returning hash`);
      total += rows.length;
    }
    return total;
  });
  const rows = await library();
  return Response.json({
    accepted: accepted.length,
    inserted,
    library: rows?.length ?? null,
  });
}
