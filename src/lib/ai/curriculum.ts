import { z } from "zod";
import { daily } from "../daily";
import { bank, digits } from "../kangaroo";

import type { Policy } from "./judge";
export const taskSchema = z.object({
  prompt: z.string().min(1),
  answer: z.string().min(1).optional(),
  difficulty: z.enum(["easy", "medium", "hard"]),
  category: z.string(),
  skill: z.number().int().min(0).max(5).optional(),
  grid: z.array(z.array(z.number().int())).optional(),
});
export type Task = z.infer<typeof taskSchema>;
export const benchmark = Array.from({ length: 25 }, (_, i) =>
  taskSchema.parse({
    ...bank[i * 5],
    difficulty: i < 8 ? "easy" : i < 17 ? "medium" : "hard",
  }),
);
export function rotation(seed: number): Task {
  const count = 6 + (seed % 3) * 2;
  // Choose the final layout first, then undo a clockwise quarter turn.
  const cell = (i: number) => 10 + ((seed * 17 + i * 13) % 79);
  const target = Array.from({ length: count / 2 }, (_, r) => [
    cell(2 * r),
    cell(2 * r + 1),
  ]);
  const start = [target.map((row) => row[1]), target.map((row) => row[0])];
  const index = seed % 5;
  const choices = Array.from(
    { length: 5 },
    (_, i) => String.fromCharCode(65 + i) + ") " + cell((i - index + 5) % 5),
  );
  return {
    category: "الدوران",
    difficulty: "medium",
    prompt:
      "شبكة صفوفها من الأعلى للأسفل وعناصر كل صف من اليسار لليمين " +
      JSON.stringify(start) +
      ". بعد تدويرها ربع دورة مع عقارب الساعة، ما العدد أعلى اليسار؟ " +
      choices.join(" "),
    answer: String.fromCharCode(65 + index),
    grid: start,
  };
}
export function checkGrid(start: number[][], value: unknown) {
  const rows = start.length,
    cols = start[0].length;
  const end = z
    .array(z.array(z.number().int()).length(rows))
    .length(cols)
    .parse(value);
  if (new Set(end.flat()).size !== rows * cols)
    throw Error("تكررت قطعة في الشبكة");
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++)
      if (start[r][c] !== end[c][rows - 1 - r])
        throw Error("خطأ دوران عند الصف " + (r + 1) + " والعمود " + (c + 1));
}
export function constraints(t: Task): Policy {
  const grid = t.grid;
  if (grid)
    return {
      expected: t.answer,
      instructions:
        "أضف إلى constraintsVerification قاعدة باسم شبكة واكتب في proof مصفوفة الصفوف النهائية بصيغة JSON نصية دون تنسيق.",
      verify: (s) =>
        checkGrid(
          grid,
          JSON.parse(
            s.constraintsVerification.find((c) => c.rule === "شبكة")?.proof ??
              "null",
          ),
        ),
    };
  if (t.skill !== undefined)
    return {
      expected: t.answer,
      verify: (s) => {
        const [a, b, c, d] = digits(t.prompt).match(/\d+/g)!.map(Number);
        const x = Number(s.finalAnswer);
        const checks = [
          [
            x === 2 * (a + c) + 2 * (b - d),
            "محيط المستطيل بعد تعديل الطول والعرض",
          ],
          [x + c === a * b, "جمع المسموح والممنوع"],
          [x - a === b * (c - 1), "عدد الزيادات أقل بواحد من رقم الموضع"],
          [x + (x + b) === a, "مجموع الخرزات بعد إضافة الفرق"],
          [x + a + b - 1 === a * b, "تقاطع الصف والعمود يحسب مرة واحدة"],
          [(x - a) * b + c === d, "تطبيق العمليات بالترتيب الأصلي"],
        ] as const;
        const [ok, rule] = checks[t.skill!];
        if (!ok) throw Error("فشل التحقق من " + rule);
      },
    };
  return { expected: t.answer };
}
export function mutations() {
  const start = [
      [1, 2, 3],
      [4, 5, 6],
    ],
    right = [
      [4, 1],
      [5, 2],
      [6, 3],
    ];
  checkGrid(start, right);
  for (const bad of [
    start,
    right.slice(1),
    [
      [4, 1],
      [5, 2],
      [6, 6],
    ],
    [
      [3, 6],
      [2, 5],
      [1, 4],
    ],
    [
      [1, 4],
      [5, 2],
      [6, 3],
    ],
  ]) {
    let rejected = false;
    try {
      checkGrid(start, bad);
    } catch {
      rejected = true;
    }
    if (!rejected) throw Error("قبل المحقق شبكة خاطئة");
  }
}
export function curriculum(day: number, failures: Task[]) {
  const batch: Task[] = [];
  for (let i = 0; i < 10; i++)
    batch.push(
      taskSchema.parse({
        ...daily(1 + (i % 2), i % 6, day, Math.floor(i / 6)),
        skill: i % 6,
        difficulty: "medium",
      }),
    );
  for (let i = 0; i < 6; i++)
    batch.push(
      failures[i] ??
        taskSchema.parse({ ...daily(4, i, day), skill: i, difficulty: "hard" }),
    );
  for (let i = 0; i < 4; i++) batch.push(rotation(4 * day + i));
  // Interleave all three groups so even short runs cover previous failures and new puzzles.
  return [
    10, 0, 16, 1, 11, 2, 3, 17, 12, 4, 13, 5, 18, 6, 14, 7, 8, 19, 15, 9,
  ].map((i) => batch[i]);
}
