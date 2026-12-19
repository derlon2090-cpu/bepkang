import { daily } from "../daily";
import { digits } from "../kangaroo";
import { exactText } from "./archive-features";
import { splitQuestion } from "./question-key";
import type { Task } from "./curriculum";

// Only recognize the platform's complete templates. A similar stem is insufficient.
const shape = (s: string) => exactText(s).replace(/\d+/g, "#");
const templates = Array.from({ length: 6 }, (_, skill) =>
  daily(1, skill, 20200),
);

export function derivedTask(prompt: string): Task | undefined {
  const { complete, stem, options, partial } = splitQuestion(prompt);
  if (partial) return;
  const skill = templates.findIndex((t) => shape(t.prompt) === shape(stem));
  if (skill !== -1 && !complete) {
    const values = digits(stem).match(/\d+/g)!.map(Number);
    if (values.some((x) => x < 1 || x > 100000)) return;
    const [a, b, c, d] = values;
    if (
      (skill === 0 && b <= d) ||
      (skill === 1 && c > a * b) ||
      (skill === 3 && b > a)
    )
      return;
    const answer = [
      2 * (a + c + b - d),
      a * b - c,
      a + b * (c - 1),
      (a - b) / 2,
      (a - 1) * (b - 1),
      (d - c) / b + a,
    ][skill];
    if (!Number.isSafeInteger(answer) || answer < 0) return;
    return {
      skill,
      prompt,
      category: templates[skill].category,
      difficulty: "medium",
      answer: String(answer),
    };
  }
  if (!complete) return;
  const match = stem.match(
    /^شبكة صفوفها من الأعلى للأسفل وعناصر كل صف من اليسار لليمين (\[\[.+\]\])\. بعد تدويرها ربع دورة مع عقارب الساعة، ما العدد أعلى اليسار؟$/,
  );
  if (!match) return;
  let grid: unknown;
  try {
    grid = JSON.parse(match[1]);
  } catch {
    return;
  }
  if (
    !Array.isArray(grid) ||
    grid.length < 2 ||
    grid.length > 12 ||
    !Array.isArray(grid[0])
  )
    return;
  const width = grid[0].length;
  if (
    width < 2 ||
    width > 12 ||
    !grid.every(
      (row) =>
        Array.isArray(row) &&
        row.length === width &&
        row.every(Number.isSafeInteger),
    ) ||
    new Set(grid.flat()).size !== grid.length * width
  )
    return;
  const choices = Object.keys(options).filter(
    (k) => options[k] === String(grid[grid.length - 1][0]),
  );
  if (choices.length !== 1 || new Set(Object.values(options)).size !== 5)
    return;
  return {
    prompt,
    category: "الدوران",
    difficulty: "medium",
    answer: choices[0],
    grid,
  };
}
