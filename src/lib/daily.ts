import { digits, exercise, grades } from "./kangaroo";

// A day is anchored at midnight in Riyadh, on both the client and server.
export const today = (ms = Date.now()) =>
  Math.floor((ms + 10800000) / 86400000);
export function numericEqual(value: string, answer: string) {
  const normalized = digits(value).replace("٫", ".");
  return (
    /^\d+(?:\.0+)?$/.test(normalized) && Number(normalized) === Number(answer)
  );
}
export const skillCount = 6;
export function daily(level: number, skill: number, day: number, round = 0) {
  const seed = day + round * 397;
  const x = 3 + level * 3 + (seed % 7),
    y = x + 1 + (Math.floor(seed / 7) % 6),
    k = 2 + (Math.floor(seed / 42) % 5);
  const total = x * y,
    bonus = (seed % Math.min(4, x - 1)) + 1;
  const options: [string, number, string[], string, string, () => number][] = [
    [
      `مستطيل طوله ${y} سم وعرضه ${x} سم. زاد الطول ${k} سم ونقص العرض ${bonus} سم. ما محيطه الجديد بالسنتيمتر؟`,
      2 * (y + k + x - bonus),
      [
        `نزيد الطول فيصبح ${y + k} سم.`,
        `نطرح من العرض فيصبح ${x - bonus} سم.`,
        "نجمع الضلعين الجديدين ونضاعف الناتج لأن لكل ضلع مقابلًا مساويًا له.",
      ],
      `2 × (${y + k} + ${x - bonus})`,
      "اجمع الأضلاع الأربعة منفردة.",
      () => y + k + x - bonus + y + k + x - bonus,
    ],
    [
      `يمكن اختيار قميص من ${x} ألوان وقبعة من ${y} ألوان. مُنعت ${k} توليفات مختلفة. كم توليفة بقيت؟`,
      total - k,
      [
        `لكل قميص ${y} اختيارات من القبعات.`,
        `نضرب عدد الألوان فنحصل على ${total} توليفة.`,
        `نستبعد التوليفات الممنوعة وعددها ${k} مرة واحدة.`,
      ],
      `${x} × ${y} − ${k}`,
      "أعد جمع الاختيارات لكل لون ثم اطرح الممنوع.",
      () => Array.from({ length: x }, () => y).reduce((a, b) => a + b, 0) - k,
    ],
    [
      `يبدأ نمط عددي بالعدد ${x} ونضيف ${k} في كل مرة. ما العدد في الموضع ${y}؟`,
      x + k * (y - 1),
      [
        "العدد الأول معطى ولا يحتاج إلى إضافة.",
        `للانتقال إلى الموضع المطلوب نضيف ${k} عدد ${y - 1} مرات.`,
        `تبلغ الزيادة ${k * (y - 1)} ونضيفها إلى البداية.`,
      ],
      `${x} + ${k} × ${y - 1}`,
      "تابع النمط حدًا حدًا.",
      () => {
        let v = x;
        for (let j = 1; j < y; j++) v += k;
        return v;
      },
    ],
    [
      `مع سلمى ${2 * x + y} خرزة حمراء وزرقاء. يزيد عدد الحمراء على الزرقاء بمقدار ${y}. كم خرزة زرقاء معها؟`,
      x,
      [
        `نستبعد ${y} خرزة حمراء حتى يتساوى اللونان.`,
        `يبقى ${2 * x} خرزة موزعة بالتساوي.`,
        "نقسم الباقي على اثنين لإيجاد عدد الخرزات الزرقاء.",
      ],
      `(${2 * x + y} − ${y}) ÷ 2`,
      "تحقق بجمع العددين ومقارنة الفرق.",
      () =>
        Array.from({ length: 2 * x + y + 1 }, (_, i) => i).find(
          (i) => i + (i + y) === 2 * x + y,
        ) ?? -1,
    ],
    [
      `شبكة فيها ${x} صفوف و${y} أعمدة. لوّنّا صفًا كاملًا وعمودًا كاملًا. كم مربعًا بقي دون تلوين؟`,
      (x - 1) * (y - 1),
      [
        `عدد مربعات الشبكة ${total}.`,
        "يشترك الصف والعمود في مربع واحد. نطرحه مرة لتجنّب عدّه مرتين.",
        `عدد المربعات الملوّنة ${x + y - 1}. نطرحه من المجموع.`,
      ],
      `${total} − (${x} + ${y} − 1)`,
      "عدّ الخلايا خارج الصف والعمود.",
      () => {
        let n = 0;
        for (let a = 1; a < x; a++) for (let b = 1; b < y; b++) n++;
        return n;
      },
    ],
    [
      `طرحنا ${x} من عدد، ثم ضربنا الناتج في ${k} وأضفنا ${bonus} فحصلنا على ${k * y + bonus}. ما العدد؟`,
      x + y,
      [
        `نعكس الإضافة بطرح ${bonus} فنحصل على ${k * y}.`,
        `نعكس الضرب بقسمة الناتج على ${k} فنحصل على ${y}.`,
        `نعكس الطرح بإعادة ${x}.`,
      ],
      `(${k * y + bonus} − ${bonus}) ÷ ${k} + ${x}`,
      "عوّض في العمليات بالترتيب الأصلي.",
      () =>
        Array.from({ length: 100 }, (_, i) => i).find(
          (i) => (i - x) * k + bonus === k * y + bonus,
        ) ?? -1,
    ],
  ];
  const [prompt, value, steps, formula, check, recount] = options[skill];
  if (value !== recount() || value < 0)
    throw Error("Invalid generated exercise");
  const date = new Date(day * 86400000).toISOString().slice(0, 10);
  const calculations = [
    [
      `${y} + ${k} = ${y + k}`,
      `${x} − ${bonus} = ${x - bonus}`,
      `${y + k} + ${x - bonus} + ${y + k} + ${x - bonus} = ${value}`,
    ],
    [`1 → ${y}`, `${x} × ${y} = ${total}`, `${value} + ${k} = ${total}`],
    [`1 → ${x}`, `${y} − 1 = ${y - 1}`, `(${value} − ${x}) ÷ ${k} + 1 = ${y}`],
    [
      `${2 * x + y} − ${y} = ${2 * x}`,
      `${2 * x} ÷ 2 = ${x}`,
      `${value} + (${value} + ${y}) = ${2 * x + y}`,
    ],
    [
      `${x} × ${y} = ${total}`,
      `${x} + ${y} − 1 = ${x + y - 1}`,
      `${x - 1} × ${y - 1} = ${value}`,
    ],
    [
      `${k * y + bonus} − ${bonus} = ${k * y}`,
      `${k * y} ÷ ${k} = ${y}`,
      `(${value} − ${x}) × ${k} + ${bonus} = ${k * y + bonus}`,
    ],
  ][skill];
  return {
    calculations,
    category: exercise(level, skill).category,
    prompt,
    answer: String(value),
    formula,
    steps,
    check,
    source: `تدريب المنصة · ${date} · الصفوف ${grades[level]} · ${round + 1}/${skill + 1}`,
  };
}
export function dailyBank(day = today()) {
  return grades.flatMap((_, level) =>
    Array.from({ length: 6 }, (_, i) => daily(level, i, day)),
  );
}
export function sessionQuestion(
  level: number,
  index: number,
  day: number,
  round: number,
  exam: boolean,
) {
  if (exam) return exercise(level, index);
  if (index < 6) return daily(level, index, day, round);
  return exercise(level, (index - 6 + 6 * ((day + round) % 5)) % 30);
}
