import { bookMetadata } from "../src/lib/ai/question-key";
import { createHash } from "node:crypto";
import fs from "node:fs";
import { z } from "zod";
import {
  exactText,
  features,
  fingerprints,
  archiveId,
} from "../src/lib/ai/archive-features";
import { inferArchetype } from "../src/lib/ai/competition-playbook";
const source = z.object({
  file: z.string(),
  digest: z.string().length(64),
  grade: z.enum(["3-4", "5-6", "7-8", "9-10", "11-12"]),
  year: z.number().int().min(2020).max(2024),
  number: z.number().int().positive(),
  page: z.number().int().positive(),
  keyPage: z.number().int().positive(),
  prompt: z.string().min(40),
  answer: z.enum(["A", "B", "C", "D", "E"]),
  proof: z.string(),
});
const data = z
  .array(source)
  .length(720)
  .parse(JSON.parse(fs.readFileSync("training-data/solutions.json", "utf8")));
const ids = new Set<string>(),
  files = new Set<string>();
const rows = data.map((r) => {
  const id = archiveId(r.grade, r.year, r.number);
  if (
    ids.has(id) ||
    r.number > (r.grade === "3-4" ? 24 : 30) ||
    r.keyPage < r.page
  )
    throw Error(id);
  ids.add(id);
  files.add(r.digest);
  const terms = features(r.prompt);
  const grams = fingerprints(r.prompt);
  if (!grams.length || !terms.length) throw Error("Empty " + id);
  // Sample every fourth fingerprint. Keep raw PDF text and diagrams off the public repository.
  return {
    ...bookMetadata(r.prompt),
    fingerprint: createHash("sha256").update(exactText(r.prompt)).digest("hex"),
    grade: r.grade,
    year: r.year,
    number: r.number,
    page: r.page,
    keyPage: r.keyPage,
    key: r.answer,
    skill: inferArchetype(r.prompt + " " + r.proof),
    terms,
    grams: grams.filter((_, i) => i % 4 === 0),
  };
});
if (files.size !== 25) throw Error("Missing or duplicated book");
rows.sort(
  (a, b) =>
    a.year - b.year || a.grade.localeCompare(b.grade) || a.number - b.number,
);
fs.writeFileSync("src/lib/ai/kangaroo-index.json", JSON.stringify(rows) + "\n");
console.log(
  "Indexed",
  files.size,
  "books,",
  ids.size,
  "question keys. Text and images remain local.",
);
