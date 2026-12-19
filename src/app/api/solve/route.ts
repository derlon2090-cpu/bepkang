import { derivedTask } from "@/lib/ai/derived";
import { constraints } from "@/lib/ai/curriculum";
import { cached, examplesFor, save, review } from "@/lib/ai/golden";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/auth";
import {
  solveQuestion,
  visualSolutionSchema,
  inspectFigure,
} from "@/lib/ai/visual-solver";
import {
  choiceToken,
  archiveEvidence,
  pageEvidence,
  confirmEvidence,
} from "@/lib/ai/verification";
import { hasAdminSession } from "@/lib/admin-auth";
import { lookupArchive, archiveStats, inferLevel } from "@/lib/ai/archive";
import { library } from "@/lib/ai/reference-memory";
import { normalizePuzzleImage } from "@/lib/image/processor";
import { dailyBank } from "@/lib/daily";
import { bank } from "@/lib/kangaroo";
import { exactText } from "@/lib/ai/archive-features";
import { compare, examples } from "@/lib/sources";

export const maxDuration = 150;
const fail = (error: string, status = 422) =>
  NextResponse.json({ error }, { status });
export async function GET() {
  if (!(await auth())?.user) return fail("سجّل الدخول مجددًا.", 401);
  const rows = await library();
  return NextResponse.json(
    { library: rows?.length ?? null },
    {
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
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

    const canPromote = await hasAdminSession();
    const memory =
      !file && !pages.length
        ? await cached(text).catch(() => undefined)
        : undefined;
    const records = library();
    let image,
      query = text,
      alternative = "",
      transcription = "",
      independent: string | undefined,
      diagram: string | undefined;
    if (file instanceof File) {
      if (!file.type.startsWith("image/") || !file.size || file.size > 500000)
        return fail("أرفق صورة صالحة أصغر من 500 كيلوبايت.", 400);
      image = await normalizePuzzleImage(Buffer.from(await file.arrayBuffer()));
      const readings = await inspectFigure(image, deep, request.signal, text);
      query = readings.query;
      alternative = readings.alternative;
      diagram = readings.diagram;
      transcription = readings.primary;
      independent = [text === query ? "" : text, readings.independent]
        .filter(Boolean)
        .join("\n");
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
    const candidates = [...new Set([query, alternative].filter(Boolean))].map(
      (input) => ({ input, hits: lookupArchive(input) }),
    );
    const archive = candidates
      .flatMap((c) => c.hits)
      .sort((a, b) => b.score - a.score)
      .filter((hit, i, all) => all.findIndex((h) => h.name === hit.name) === i);
    const grade = inferLevel(archive, query);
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
    const evidence = candidates.flatMap(({ input, hits }) => [
      ...archiveEvidence(input, hits),
      ...pageEvidence(input, readable),
      ...(rows ?? []).flatMap((r) =>
        r.source === "OWNER_VERIFIED" &&
        r.answer &&
        exactText(r.pattern) === exactText(input)
          ? [
              {
                source: r.file || "مرجع معتمد · " + r.id.slice(0, 8),
                answer: choiceToken(input, r.answer),
              },
            ]
          : [],
      ),
    ]);
    matches.push(
      ...archive.slice(0, 2).map(({ name, page, exact, score, excerpt }) => ({
        name,
        page,
        exact,
        score,
        excerpt,
      })),
    );
    const report = {
      archive: archiveStats,
      diagram,
      verifiedBy: "",
      method: "review",
      matches,
      read: readable.length,
      skipped: pages.length - readable.length,
      library: rows?.length ?? null,
      bank: bank.length + daily.length,
    };
    const canonical = exactText(text);
    const known =
      !image &&
      [...daily, ...bank].find((x) => exactText(x.prompt) === canonical);
    if (known) {
      report.method = "verified";
      report.verifiedBy = confirmEvidence(
        [{ source: known.source, answer: known.answer }, ...evidence],
        known.answer,
      );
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
    }
    const derived = !image ? derivedTask(text) : undefined;
    if (derived?.answer)
      evidence.unshift({
        source: "فحص القيود والتعويض",
        answer: derived.answer,
      });
    if (evidence.length) {
      report.verifiedBy = confirmEvidence(evidence);
      report.method = derived ? "verified" : "reference";
    }
    if (
      memory &&
      (!derived || memory.method === "verified") &&
      (!evidence.length || memory.solution.finalAnswer === evidence[0].answer)
    ) {
      report.verifiedBy ||= "بنك الحلول المحفوظة";
      if (!evidence.length) report.method = memory.method;
      return NextResponse.json({
        report,
        solution: memory.solution,
        canPromote,
      });
    }
    if (!evidence.length && !process.env.DEEPSEEK_API_KEY)
      throw Error("NO_KEY");
    const few = await examplesFor(query).catch(() => "");

    let reason = "";
    const solution = await solveQuestion(
      [image && text === query ? "" : text, transcription]
        .filter(Boolean)
        .join("\n"),
      image,
      deep,
      few +
        "\n" +
        archive
          .map((x) =>
            x.excerpt.replace(/^مفتاح نسخة الكتاب فقط.*?اعتماده\. /, ""),
          )
          .join("\n"),
      grade,
      request.signal,
      independent,
      query,
      {
        ...(derived ? constraints(derived) : { expected: evidence[0]?.answer }),
        onFailure: (message) => {
          reason = message;
        },
      },
    ).catch(async (error) => {
      if (derived && !pages.length && !request.signal.aborted)
        await review(derived, reason || "لم يجتز التحقق").catch(() =>
          console.warn("Review bank unavailable"),
        );
      throw error;
    });
    if (evidence.length) {
      confirmEvidence(evidence, solution.finalAnswer);
      solution.constraintsVerification.push({
        rule: derived ? "التحقق البرمجي" : "مطابقة مفتاح الإجابة",
        proof: report.verifiedBy,
        satisfied: true,
      });
    } else {
      report.method = "consensus";
      report.verifiedBy = "تطابقت الإجابة وأدلة القيود في مسارين مستقلين";
    }
    if (!image && !pages.length)
      await save(
        derived ?? {
          prompt: text,
          category: solution.category,
          difficulty: "hard",
          answer: evidence[0]?.answer,
        },
        solution,
        derived ? "verified" : evidence.length ? "reference" : "consensus",
      ).catch(() => console.warn("Solution cache unavailable"));
    return NextResponse.json({ report, solution, canPromote });
  } catch (e) {
    if (e instanceof Error && e.message === "NO_KEY")
      return fail(
        "لم أجد مفتاح إجابة مطابقًا. أرسل السؤال كاملًا مع الخيارات أو أرفق مرجعًا يورد نص السؤال متبوعًا بعبارة «الإجابة:» وقيمتها.",
      );
    if (e instanceof Error && e.message === "KEY_CONFLICT")
      return fail(
        "اختلفت النتيجة عن مفتاح الإجابة أو تعارضت المراجع. راجع نص السؤال وترتيب الخيارات.",
      );
    if (e instanceof Error && e.message === "VISUAL_CONFLICT")
      return fail(
        "اختلفت قراءتا الشكل. أرسل صورة أوضح تُظهر الأرقام والخيارات كاملة.",
      );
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
