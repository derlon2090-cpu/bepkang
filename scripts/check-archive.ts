import assert from "node:assert/strict";
import fs from "node:fs";
import {
  choiceToken,
  archiveEvidence,
  confirmEvidence,
  pageEvidence,
} from "../src/lib/ai/verification";
import { archiveStats, inferLevel, lookupArchive } from "../src/lib/ai/archive";
import index from "../src/lib/ai/kangaroo-index.json";
assert.equal(archiveStats.files, 25);
assert.equal(index.length, 720);
const example = lookupArchive(
  "ما هو أقل عدد من السلالم يجب على رجل الإطفاء استخدامها للوصول إلى النار من دون القفز؟",
  "3-4",
);
assert.ok(example.some((m) => m.page === 3 && m.name.includes("2024")));
assert.ok(example.every((m) => !m.exact));
assert.equal(lookupArchive("سؤال عن السفر").length, 0);
const stem =
  "ما هو أقل عدد من السلالم يجب على رجل الإطفاء استخدامها للوصول إلى النار من دون القفز؟";
const full = stem + " (A) 4 (B) 5 (C) 6 (D) 7 (E) 8";
const lookup = (q: string) => archiveEvidence(q, lookupArchive(q));
assert.match(inferLevel(lookupArchive(full), full), /ثالث ورابع/);
assert.match(confirmEvidence(lookup(full), "C"), /2024/);
assert.equal(choiceToken(full, "٦"), "C");
assert.equal(choiceToken(full.replace("7", "6"), "6"), "6");
assert.equal(
  lookup(full.replace("6", "7").replace("D) 7", "D) 6"))[0].answer,
  "D",
);
assert.throws(() => confirmEvidence(lookup(stem)), /NO_KEY/);
assert.throws(() => confirmEvidence(lookup(full.replace("8", "9"))), /NO_KEY/);
assert.throws(() => confirmEvidence(lookup(full), "B"), /KEY_CONFLICT/);
const uploaded = (q: string, answer: string) => ({
  name: "مفتاح",
  page: 3,
  text: q + " الإجابة: " + answer,
});
assert.equal(pageEvidence(full, [uploaded(full, "٦")])[0].answer, "C");
assert.throws(
  () =>
    confirmEvidence([
      ...lookup(full),
      ...pageEvidence(full, [uploaded(full, "B")]),
    ]),
  /KEY_CONFLICT/,
);
assert.equal(
  pageEvidence("ما قيمة التعبير 2²؟", [uploaded("ما قيمة التعبير 22؟", "22")])
    .length,
  0,
);
if (fs.existsSync("training-data/solutions.json")) {
  const records = JSON.parse(
    fs.readFileSync("training-data/solutions.json", "utf8"),
  );
  let partial = 0;
  for (const r of records) {
    const matches = lookupArchive(r.prompt, r.grade);
    const isMatch = (m: (typeof matches)[number]) =>
      m.page === r.page &&
      m.name.includes(String(r.year)) &&
      m.name.includes(r.grade) &&
      m.name.endsWith("س " + r.number);
    assert.ok(
      matches.some(
        (m) =>
          m.exact && isMatch(m) && m.excerpt.includes("(" + r.answer + ")"),
      ),
      r.file + " " + r.number,
    );
    const reduced = r.prompt
      .replace(/^.*?\d+\s*[-._)]\s*/, "")
      .split(" ")
      .slice(0, 24)
      .join(" ");
    if (lookupArchive(reduced, r.grade).some(isMatch)) partial++;
  }
  console.log("Exact matches", records.length, "first 24 words", partial);
}
console.log("Offline archive checks passed");
