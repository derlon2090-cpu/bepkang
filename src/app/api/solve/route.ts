import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import { solveQuestion, visualSolutionSchema } from "@/lib/ai/visual-solver";
import { describeImage } from "@/lib/ai/visual-solver";
import { gradeLevels, gradeBands } from "@/lib/grade-level";
import { hasAdminSession } from "@/lib/admin-auth";
import { lookupArchive, archiveStats } from "@/lib/ai/archive";
import { library } from "@/lib/ai/reference-memory";
import { normalizePuzzleImage } from "@/lib/image/processor";
import { dailyBank } from "@/lib/daily";
import { bank } from "@/lib/kangaroo";
import { clean, compare, examples } from "@/lib/sources";

export const maxDuration = 60;
const fail = (error: string, status = 422) =>
  NextResponse.json({ error }, { status });
export async function POST(request: Request) {
  try {
    if (!(await auth())?.user) return fail("سجّل الدخول مجددًا.", 401);
    if (Number(request.headers.get("content-length")) > 4000000)
      return fail("حجم المرفقات كبير. قسّم الملفات أو صغّر الصورة.", 413);
    const form = await request.formData();
    const file = form.get("image"),
      text = String(form.get("text") ?? "").trim(),
      deep = form.get("deepMode") === "true";
    const pages = z
      .array(
        z.object({
          name: z.string().max(255),
          page: z.number().int().positive(),
          text: z.string().max(100000),
        }),
      )
      .max(500)
      .parse(JSON.parse(String(form.get("pages") ?? "[]")));
    if ((!text && !file) || text.length > 6000)
      return fail("أرسل صورة أو نصًا حتى 6000 حرف.", 400);
    if (file !== null && !(file instanceof File))
      return fail("المرفق غير صالح.", 400);
    const grade = z.enum(gradeLevels).parse(form.get("grade") ?? "تلقائي");
    const canPromote = await hasAdminSession();
    const records = library();
    let image,
      query = text,
      transcription = "";
    if (file instanceof File) {
      if (!file.type.startsWith("image/") || !file.size || file.size > 500000)
        return fail("أرفق صورة صالحة أصغر من 500 كيلوبايت.", 400);
      image = await normalizePuzzleImage(Buffer.from(await file.arrayBuffer()));
      transcription = await describeImage(image, deep, request.signal);
      query = transcription.split("\n")[0] || text;
    }
    const rows = await records;
    const refs = (rows ?? []).map((r) => ({
      name:
        r.file ||
        (["AUGMENTED", "SELF_INVENTED"].includes(r.source)
          ? "تمرين مولّد"
          : "مكتبة كانجارو") +
          " · " +
          r.id.slice(0, 8),
      page: 0,
      text: r.pattern + " " + r.strategy,
    }));
    const readable = pages.filter((p) => p.text.trim());
    const daily = dailyBank();
    const archive = lookupArchive(
      query,
      gradeBands[gradeLevels.indexOf(grade)],
    );
    const matches = compare(query, [
      ...readable,
      ...refs,
      ...daily.map((q) => ({
        name: q.source,
        page: 0,
        text: q.prompt + " " + q.steps.join(" "),
      })),
      ...examples,
    ]);
    matches.push(...archive);
    const report = {
      archive: archiveStats,
      matches,
      read: readable.length,
      skipped: pages.length - readable.length,
      library: rows?.length ?? null,
      bank: bank.length + daily.length,
    };
    const canonical = clean(text);
    const known =
      !image && [...daily, ...bank].find((x) => clean(x.prompt) === canonical);
    if (known)
      return NextResponse.json({
        report,
        canPromote,
        solution: visualSolutionSchema.parse({
          socraticHints: known.steps,
          competition: "KANGAROO",
          problemSummary: text,
          category: known.category,
          finalAnswer: known.answer,
          verificationExplanation: known.formula + " = " + known.answer,
          steps: known.steps.map((instruction, i) => ({
            instruction,
            stepNumber: i + 1,
            actionBadge: ["فهم المعطيات", "الحساب", "الاستنتاج"][i],
            annotationType: "HIGHLIGHT_BOX",
            color: "#0E7669",
            stateAfterMove:
              i === 2
                ? known.formula + " = " + known.answer
                : known.calculations[i],
          })),
          constraintsVerification: [
            {
              rule: "تحقق من النتيجة",
              proof: known.calculations[2],
              satisfied: true,
            },
          ],
        }),
      });
    const solution = await solveQuestion(
      [text, transcription].filter(Boolean).join("\n"),
      image,
      deep,
      matches.map((x) => x.excerpt.replace(/^مفتاح نسخة الكتاب فقط.*?اعتماده\. /,"")).join("\n"),
      grade,
      request.signal,
    );
    return NextResponse.json({ report, solution, canPromote });
  } catch (e) {
    if (e instanceof z.ZodError || e instanceof SyntaxError)
      return fail("لم يكتمل الحل أو دليله. راجع المعطيات وحاول مجددًا.");
    if (e instanceof Error && e.message === "DISAGREE")
      return fail(
        "اختلف الحلان. تأكد من الأرقام والخيارات قبل اعتماد الإجابة.",
      );
    if (e instanceof Error && e.message === "INCOMPLETE")
      return fail("أضف المعطيات الناقصة أو صورة السؤال كاملة.");
    return fail("تعذر الاتصال بخدمة التحليل أو قراءة المرفق. حاول مجددًا.", 503);
  }
}
