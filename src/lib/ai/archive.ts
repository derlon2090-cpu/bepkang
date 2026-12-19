import { createHash } from "node:crypto";
import rows from "./kangaroo-index.json";
import { exactText, features, fingerprints } from "./archive-features";
import { PLAYBOOK, type Archetype } from "./competition-playbook";

import { splitQuestion, stemKey } from "./question-key";
import { gradeBands, gradeLevels } from "../grade-level";
const frequencies = new Map<number, number>();
for (const row of rows)
  for (const t of row.terms) frequencies.set(t, (frequencies.get(t) ?? 0) + 1);
const idf = (t: number) =>
  1 + Math.log((rows.length + 1) / (1 + (frequencies.get(t) ?? 0)));
const index = rows.map((row) => ({
  ...row,
  terms: new Set(row.terms),
  grams: new Set(row.grams),
}));
export const archiveStats = {
  questions: rows.length,
  files: new Set(rows.map((r) => r.year + "-" + r.grade)).size,
};

export function lookupArchive(query: string, band = "") {
  const stem = stemKey(splitQuestion(query).stem);
  const words = features(query),
    grams = new Set(fingerprints(query));
  if (!stem && (words.length < 4 || grams.size < 12)) return [];
  const fingerprint = createHash("sha256")
    .update(exactText(query))
    .digest("hex");
  const total = words.reduce((v, w) => v + idf(w), 0);
  const scored = index
    .map((r) => {
      let hits = 0;
      for (const g of r.grams) if (grams.has(g)) hits++;
      const coverage = Math.min(1, (4 * hits) / Math.max(1, grams.size));
      const lexical =
        words.reduce((v, w) => v + (r.terms.has(w) ? idf(w) : 0), 0) /
        Math.max(1, total);
      return {
        r,
        score:
          fingerprint === r.fingerprint
            ? 2
            : stem && r.stems.includes(stem)
              ? 1.5
              : 0.58 * lexical + 0.42 * coverage,
        hits,
      };
    })
    .filter((x) => x.score > 1 || (x.hits >= 3 && x.score >= 0.53))
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.r.grade === band) - Number(a.r.grade === band),
    );
  return scored
    .filter((hit, i) => i < 2 || hit.score >= 1.5)
    .map(({ r, score }) => {
      const exact = score === 2;
      const skill = PLAYBOOK[r.skill as Archetype];
      const name =
        "كانجارو " + r.year + " · الصفوف " + r.grade + " · س " + r.number;
      // Similar wording cannot establish that the image or the order of options is unchanged.
      return {
        name,
        grade: r.grade,
        key: r.key,
        keyPage: r.keyPage,
        options: r.options,
        page: r.page,
        exact,
        score,
        excerpt:
          (exact
            ? "مفتاح نسخة الكتاب فقط (" +
              r.key +
              ")، صفحة الحل " +
              r.keyPage +
              ". تحقّق من ترتيب الخيارات والرسم قبل اعتماده. "
            : "") +
          skill.label +
          " · " +
          skill.rules +
          " " +
          skill.traps,
      };
    });
}
export type ArchiveHit = ReturnType<typeof lookupArchive>[number];
export function inferLevel(hits: ArchiveHit[], text: string) {
  const best = hits[0];
  if (
    best &&
    best.score >= 0.76 &&
    (!hits[1] ||
      best.score - hits[1].score > 0.07 ||
      best.grade === hits[1].grade)
  ) {
    return gradeLevels[gradeBands.indexOf(best.grade)];
  }
  if (/لوغاريتم|مثلثات|جيب الزاوية|توافقات|تفاضل/.test(text))
    return gradeLevels[6];
  if (/دالة|متباينة|متتالية|تربيعي|فيثاغورس/.test(text)) return gradeLevels[5];
  if (/نسبة|معادلة|زاوي|احتمال|جذر/.test(text)) return gradeLevels[4];
  return text.length < 95 ? gradeLevels[2] : gradeLevels[3];
}
