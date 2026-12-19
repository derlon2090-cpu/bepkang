import assert from "node:assert/strict";
import { bank, digits } from "../src/lib/kangaroo";
import { compare, examples } from "../src/lib/sources";
import {
  inspectFigure,
  parseVisualSolution,
} from "../src/lib/ai/visual-solver";
assert.equal(bank.length, 150);
assert.equal(new Set(bank.map((x) => x.prompt)).size, 150);
for (const [i, q] of bank.entries()) {
  const [a, b, c, d] = digits(q.prompt).match(/\d+/g)!.map(Number);
  let expected = 0;
  switch (i % 6) {
    case 0:
      expected = a + a + b + b - 2;
      break;
    case 1:
      for (let j = 1; j < a; j++) expected += j;
      break;
    case 2:
      expected = [a, b, c][(d - 1) % 3];
      break;
    case 3:
      expected =
        Array.from({ length: a + 1 }, (_, j) => j).find(
          (j) => j * 4 + (a - j) * 2 === b,
        ) ?? -1;
      break;
    case 4:
      for (let x = 0; x < a; x++)
        for (let y = 0; y < b; y++)
          if (!x || !y || x === a - 1 || y === b - 1) expected++;
      break;
    case 5:
      expected =
        Array.from({ length: 100 }, (_, j) => j).find(
          (j) => (j * 2 + a) / b === c,
        ) ?? -1;
  }
  assert.equal(String(expected), q.answer, q.prompt);
  assert.equal(compare(q.prompt, examples)[0]?.name, q.source);
}
const page = { name: "مرجع.pdf", text: "احسب العدد الناقص ١٢٣", page: 4 };
assert.equal(compare("احسب العدد الناقص 12", [page])[0]?.exact, false);
assert.equal(compare("احسب العدد الناقص 123", [page])[0]?.exact, true);
assert.throws(() => parseVisualSolution('{"steps":[],"finalAnswer":""}'));
console.log(
  "150 unique questions, answers and sources checked. Digit boundaries and malformed reply tested.",
);
import {
  dailyBank,
  today,
  sessionQuestion,
  numericEqual,
} from "../src/lib/daily";
assert.equal(
  today(Date.UTC(2026, 10, 10, 21)),
  today(Date.UTC(2026, 10, 10, 20, 59)) + 1,
);
for (let day = 21000; day < 21365; day++) {
  const questions = dailyBank(day);
  assert.equal(questions.length, 30);
  for (const [i, q] of questions.entries()) {
    assert.equal(q.steps.length, 3);
    assert.ok(Number(q.answer) > 0);
    assert.notEqual(
      q.prompt,
      sessionQuestion(Math.floor(i / 6), i % 6, day + 1, 0, false).prompt,
    );
  }
}
for (let level = 0; level < 5; level++) {
  const list = Array.from(
    { length: 36 },
    (_, i) => sessionQuestion(level, i, 21000, 0, false).prompt,
  );
  assert.equal(new Set(list).size, 36);
}
assert.ok(numericEqual("٠٠٣", "3") && numericEqual("۳٫۰", "3"));
assert.ok(!numericEqual("3e0", "3") && !numericEqual("", "0"));
console.log("365 days / 10950 generated exercises passed independent checks.");
async function checkReadings() {
  const original = globalThis.fetch;
  const apiKey = process.env.OPENAI_API_KEY;
  process.env.OPENAI_API_KEY = "mock";
  const image = { mimeType: "image/jpeg", base64: "mock" };
  const a = {
    text: "ما مساحة المربع؟",
    diagram: "مربع طول ضلعه 7 سم",
    hasDiagram: true,
    missing: [],
    labels: ["7"],
    options: { A: "14", B: "28", C: "49", D: "56", E: "77" },
  };
  const responses = [
    a,
    { ...a, labels: ["8"] },
    a,
    { ...a, options: { ...a.options, C: "56", D: "49" } },
    { ...a, labels: [] },
    a,
    a,
    a,
    { ...a, missing: ["الضلع"] },
  ];
  try {
    globalThis.fetch = async (_url, init) => {
      const request = JSON.parse(String(init?.body));
      assert.equal(request.response_format.json_schema.strict, true);
      const reading = responses.shift();
      return Response.json({
        choices: [{ message: { content: JSON.stringify(reading) } }],
      });
    };
    await assert.rejects(inspectFigure(image), /VISUAL_CONFLICT/);
    await assert.rejects(inspectFigure(image), /VISUAL_CONFLICT/);
    const result = await inspectFigure(image);
    assert.ok(result.query.includes("(C) 49"));
    assert.equal(result.diagram, a.diagram);
    await assert.rejects(inspectFigure(image), /INCOMPLETE/);
    assert.equal(responses.length, 0);
    console.log(
      "Passed diagram conflict, missing field, retry and option-order checks.",
    );
  } finally {
    globalThis.fetch = original;
    if (apiKey === undefined) delete process.env.OPENAI_API_KEY;
    else process.env.OPENAI_API_KEY = apiKey;
  }
}
void checkReadings().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
