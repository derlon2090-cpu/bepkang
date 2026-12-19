import { digits } from "../kangaroo";
import type { Page } from "../sources";
import type { ArchiveHit } from "./archive";
import { exactText } from "./archive-features";
import { splitQuestion } from "./question-key";

export type Evidence = { source: string; answer: string };
export const answerToken = (s: string) =>
  digits(s)
    .replace(/^\(?([A-Ea-e])\)?$/, (_, c: string) => c.toUpperCase())
    .replace(/٫/g, ".");
// Only map a numeric answer to a letter when exactly one listed value matches.
export function choiceToken(question: string, answer: string) {
  const token = answerToken(answer);
  const { complete, options } = splitQuestion(question);
  if (!complete || !/^[-+]?\d+(?:\.\d+)?%?$/.test(token)) return token;
  const matches = Object.entries(options).filter(
    ([, value]) => answerToken(value) === token,
  );
  return matches.length === 1 ? matches[0][0] : token;
}
export function archiveEvidence(query: string, hits: ArchiveHit[]): Evidence[] {
  const q = splitQuestion(query);
  const results: Evidence[] = [];
  for (const hit of hits) {
    if (hit.score < 1.5) continue;
    let answer = hit.key;
    let source = hit.name + " · ص " + hit.keyPage;
    if (!hit.exact) {
      // A matching stem is only enough if all five numeric values also match.
      if (hit.options.length !== 5 || !q.complete) continue;
      const options = Object.entries(q.options).map(([k, v]) => [
        k,
        answerToken(v),
      ]);
      if (
        options.some(([, v]) => !hit.options.includes(v)) ||
        new Set(options.map(([, v]) => v)).size !== 5
      )
        continue;
      const value = hit.options["ABCDE".indexOf(hit.key)];
      const found = options.find(([, v]) => v === value);
      if (!found) continue;
      answer = found[0];
      if (answer !== hit.key)
        source += " · رُوجعت قيمة الخيار بعد تغيير الترتيب";
    }
    results.push({ source, answer });
  }
  return results;
}
export function pageEvidence(query: string, pages: Page[]): Evidence[] {
  const q = exactText(query);
  if (q.length < 12) return [];
  const found: Evidence[] = [];
  for (const p of pages) {
    const text = exactText(p.text);
    const at = text.indexOf(q);
    if (at < 0 || at !== text.lastIndexOf(q)) continue;
    const before = text.slice(0, at).trim();
    if (
      before &&
      !/[.؟?!:]\s*$/.test(before) &&
      !/(?:^|\s)\d{1,2}[.)-]$/.test(before)
    )
      continue;
    const match = text
      .slice(at + q.length)
      .match(
        /^\s*(?:الحل|الإجابة(?: الصحيحة)?|الجواب|answer)\s*[:=]\s*(\(?[A-E]\)?|-?\d+(?:[.٫]\d+)?)(?=\s*$|[؛،]|[.](?:\s|$))/i,
      );
    if (match)
      found.push({
        source: p.name + " · ص " + p.page,
        answer: choiceToken(query, match[1]),
      });
  }
  return found;
}
export function confirmEvidence(evidence: Evidence[], answer?: string) {
  if (!evidence.length) throw Error("NO_KEY");
  const keys = new Set(evidence.map((e) => answerToken(e.answer)));
  if (
    keys.size !== 1 ||
    (answer !== undefined && !keys.has(answerToken(answer)))
  )
    throw Error("KEY_CONFLICT");
  return evidence[0].source;
}
