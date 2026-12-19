import assert from "node:assert/strict";
import fs from "node:fs";
import { archiveStats, lookupArchive } from "../src/lib/ai/archive";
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
