export const PLAYBOOK = {
  GEOMETRY: {
    label: "الهندسة والتصور المكاني",
    rules:
      "احسب المظلل بالطرح أو إعادة التركيب. تتبع حدود المحيط الخارجية، واستعمل الزوايا المتبادلة ومجموع زوايا المضلع. في شبكات المكعب تتبع الأوجه المتقابلة بعد الطي والاتجاه بعد الدوران والانعكاس.",
    traps:
      "لا تقِس من مظهر الرسم ولا تضف الحواف الداخلية أو تخلط الانعكاس بالدوران.",
  },
  NUMBERS: {
    label: "الأعداد والحساب",
    rules:
      "اختبر الزوجية والقواسم والأعداد الأولية وبواقي القسمة ودورة الآحاد. اختزل الكسور ووحّد مقامها واستعمل النسب.",
    traps:
      "الباقي صفر يقابل آخر عنصر في الدورة. لا تقارن بسطين بمقامين مختلفين.",
  },
  ALGEBRA: {
    label: "الجبر والمسائل اللفظية",
    rules:
      "مثّل الميزان والصور بمعادلات. ثبّت فرق الأعمار ووحّد وحدات الزمن والمسافة والسرعة. اجمع معدلات العمل ثم عوّض في النص.",
    traps:
      "لا تجمع الأزمنة عوضًا عن المعدلات ولا تهمل اختلاف عدد الرموز أو وحدات القياس.",
  },
  COUNTING: {
    label: "العد والتوافقيات والاحتمال",
    rules:
      "حدّد أثر الترتيب والتكرار. عدّ مسارات الشبكة من الخلايا السابقة، واستعمل التوافيق للمصافحات والشمول والاستبعاد للتقاطع، ومبدأ الحمام للضمان. احسب الاحتمال من فضاء متساوي الفرص.",
    traps: "تجنّب عد الزوج مرتين ولا تفترض الاستقلال.",
  },
  LOGIC: {
    label: "المنطق واستبعاد الخيارات",
    rules:
      "اعمل بالعكس. جرّب الحدود القصوى والصغرى والآحاد والزوجية. اختبر كل خيار مقابل كل شرط وأثبت وحدانية الحل.",
    traps: "الاستبعاد الجزئي أو مثال واحد لا يثبتان التفرد.",
  },
} as const;
export type Archetype = keyof typeof PLAYBOOK;
export function inferArchetype(text: string): Archetype {
  if (
    /محيط|زاوي|مساح|مثلث|مستطيل|مربع|تناظر|تدوير|دوران|انعكاس|طيّ|شبكة مكعب|مظلل|cube|angle|area|perimeter|square|triangle|fold|rotation|symmetr|shaded/i.test(
      text,
    )
  )
    return "GEOMETRY";
  if (
    /طرق|مختلفة|احتمال|مصافح|ترتيب|ways|arrang|paths|probability|handshake/i.test(
      text,
    )
  )
    return "COUNTING";
  if (
    /أعمار|عمر|سرع|ميزان|وزن|ساعة|minutes?|speed|ages?|hours?|scale|weigh/i.test(
      text,
    )
  )
    return "ALGEBRA";
  if (
    /أرقام|أعداد|قسمة|باقي|عدد صحيح|أولي|كسر|زوجي|digit|divis|integer|prime|remainder|fraction|even|odd/i.test(
      text,
    )
  )
    return "NUMBERS";
  return "LOGIC";
}
export function playbookContext(a: Archetype) {
  const p = PLAYBOOK[a];
  return [p.label, p.rules, p.traps, PLAYBOOK.LOGIC.rules].join("\n");
}
