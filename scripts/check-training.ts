import { derivedTask } from "../src/lib/ai/derived";
import assert from "node:assert/strict";
import { judge, BudgetStop } from "../src/lib/ai/judge";
import {
  benchmark,
  curriculum,
  mutations,
  constraints,
} from "../src/lib/ai/curriculum";
import {
  solveQuestion,
  visualSolutionSchema,
} from "../src/lib/ai/visual-solver";
import { splitQuestion } from "../src/lib/ai/question-key";
const sample = (finalAnswer: string, proof = "2 + 2 = 4") =>
  visualSolutionSchema.parse({
    competition: "KANGAROO",
    category: "حساب",
    problemSummary: "2+2",
    socraticHints: ["١", "٢", "٣"],
    steps: [
      {
        stepNumber: 1,
        actionBadge: "اجمع",
        instruction: "نجمع",
        stateAfterMove: proof,
        annotationType: "CIRCLE",
        color: "#ABCDEF",
      },
    ],
    constraintsVerification: [{ rule: "جمع", proof, satisfied: true }],
    finalAnswer,
    verificationExplanation: proof,
  });
async function main() {
  mutations();
  let benchmarkCalls = 0;
  await assert.rejects(
    judge("q", { expected: "4", firstAttemptOnly: true }, async () => {
      benchmarkCalls++;
      return sample("3");
    }),
    /KEY_CONFLICT/,
  );
  assert.equal(benchmarkCalls, 1);
  assert.equal(new Set(benchmark.map((t) => t.prompt)).size, 25);
  for (let i = 20000; i < 20365; i++) {
    const batch = curriculum(i, []);
    assert.equal(batch[0].difficulty, "hard");
    assert.equal(batch.slice(0, 10).filter((t) => t.grid).length, 2);
    assert.equal(new Set(batch.map((t) => t.prompt)).size, 20);
    for (const t of batch) {
      assert.equal(derivedTask(t.prompt)?.answer, t.answer, t.prompt);
      const s = sample(t.answer!);
      if (t.grid) {
        const end = t.grid[0].map((x, j) => [t.grid![1][j], x]);
        assert.equal(
          splitQuestion(t.prompt).options[t.answer!],
          String(end[0][0]),
        );
        s.constraintsVerification.push({
          rule: "شبكة",
          proof: JSON.stringify(end),
          satisfied: true,
        });
      }
      const check = constraints(t).verify!;
      check(s);
      if (!t.grid) assert.throws(() => check(sample("99999")));
    }
  }
  await assert.rejects(
    judge("q", {}, async (n) => sample("4", String(n))),
    /DISAGREE/,
  );
  assert.equal(
    (await judge("q", {}, async (n) => sample(n === 2 ? "3" : "4")))
      .finalAnswer,
    "4",
  );
  await assert.rejects(
    judge("q A) 1 B) 2 C) 3 D) 4 E) 5", { expected: "D" }, async () =>
      sample("D"),
    ),
    /استبعاد/,
  );
  let calls = 0;
  await assert.rejects(
    judge("q", {}, async () => {
      calls++;
      throw new BudgetStop();
    }),
    BudgetStop,
  );
  assert.equal(calls, 1);
  process.env.OPENAI_API_KEY = process.env.DEEPSEEK_API_KEY = "mock";
  const original = globalThis.fetch;
  const models: string[] = [];
  try {
    globalThis.fetch = async (url, init) => {
      models.push(new URL(String(url)).hostname);
      if (models.length === 3)
        assert.match(
          JSON.parse(String(init?.body)).messages[0].content[0].text,
          /المفتاح/,
        );
      return Response.json({
        choices: [
          {
            message: {
              content: JSON.stringify(
                models.length === 1
                  ? {}
                  : sample(models.length === 2 ? "3" : "4"),
              ),
            },
          },
        ],
      });
    };
    const result = await solveQuestion(
      "2+2",
      undefined,
      false,
      "",
      "",
      undefined,
      undefined,
      undefined,
      { expected: "4" },
    );
    assert.equal(result.finalAnswer, "4");
    assert.deepEqual(models, [
      "api.deepseek.com",
      "api.deepseek.com",
      "api.openai.com",
    ]);
  } finally {
    globalThis.fetch = original;
  }
  console.log(
    "7300 curriculum tasks, mutations, consensus, budget stop, choices and retries passed",
  );
}
void main();
