import { createHash } from "node:crypto";
import rows from "./kangaroo-index.json";
import { exactText, features, fingerprints } from "./archive-features";
import { PLAYBOOK, type Archetype } from "./competition-playbook";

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
  const words = features(query),
    grams = new Set(fingerprints(query));
  if (words.length < 4 || grams.size < 12) return [];
  const fingerprint = createHash("sha256")
    .update(exactText(query))
    .digest("hex");
  const total = words.reduce((v, w) => v + idf(w), 0);
  const scored = index
    .map((r) => {
      let hits = 0;
      for (const g of r.grams) if (grams.has(g)) hits++;
      const coverage = Math.min(1, (4 * hits) / grams.size);
      const lexical =
        words.reduce((v, w) => v + (r.terms.has(w) ? idf(w) : 0), 0) / total;
      return {
        r,
        score:
          fingerprint === r.fingerprint ? 2 : 0.58 * lexical + 0.42 * coverage,
        hits,
      };
    })
    .filter((x) => x.hits >= 3 && x.score >= 0.53)
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(b.r.grade === band) - Number(a.r.grade === band),
    );
  return scored.slice(0, 2).map(({ r, score }) => {
    const exact = score === 2;
    const skill = PLAYBOOK[r.skill as Archetype];
    const name =
      "كانجارو " + r.year + " · الصفوف " + r.grade + " · س " + r.number;
    // Similar wording cannot establish that the image or the order of options is unchanged.
    return {
      name,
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
