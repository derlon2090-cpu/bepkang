import dotenv from "dotenv";
dotenv.config({ path: ".env.local" });
import { z } from "zod";
import { mkdtemp, readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { extname, join, parse } from "node:path";
import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { normalizePuzzleImage } from "../src/lib/image/processor";
import { solvePuzzle, visualSolutionSchema } from "../src/lib/ai/visual-solver";
import { embedText } from "../src/lib/ai/reference-memory";
import { inferArchetype, PLAYBOOK } from "../src/lib/ai/competition-playbook";
import { getDb, closeDb } from "../src/lib/db";
import { referenceExamples } from "../src/lib/db/schema";

async function walk(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map((entry) =>
        entry.isDirectory()
          ? walk(join(dir, entry.name))
          : [join(dir, entry.name)],
      ),
    )
  ).flat();
}
const execFileAsync = promisify(execFile);
const imageExtensions = new Set([".png", ".jpg", ".jpeg", ".webp"]);

/** Renders PDFs to isolated PNG pages so PDFs and image-only folders share one ingestion path. */
async function renderPdf(
  pdf: string,
): Promise<{ folder: string; images: string[] }> {
  const folder = await mkdtemp(join(tmpdir(), "kangaroo-pdf-"));
  const prefix = join(folder, "page");
  try {
    await execFileAsync(process.env.PDFTOPPM_PATH ?? "pdftoppm", [
      "-png",
      "-r",
      "160",
      pdf,
      prefix,
    ]);
  } catch (error) {
    await rm(folder, { recursive: true, force: true });
    throw new Error(
      `تعذر تحويل PDF (${parse(pdf).base}). ثبّت Poppler أو عيّن PDFTOPPM_PATH. ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  return {
    folder,
    images: (await walk(folder))
      .filter((file) => extname(file).toLowerCase() === ".png")
      .sort(),
  };
}
async function importBooks(path: string, dry: boolean) {
  const rows = z
    .array(
      z.object({
        grade: z.string(),
        year: z.number(),
        number: z.number(),
        file: z.string(),
        page: z.number(),
        keyPage: z.number(),
        answer: z.enum(["A", "B", "C", "D", "E"]),
        prompt: z.string().min(40),
        proof: z.string(),
        digest: z.string().length(64),
      }),
    )
    .parse(JSON.parse(await readFile(path, "utf8")));
  const db = getDb();
  const records = rows.map((r) => {
    const archetype = inferArchetype(r.prompt + " " + r.proof);
    const sourceFile = r.file + " · س " + r.number + " · ص " + r.page;
    const imageHash = createHash("sha256")
      .update("book:" + r.digest + ":" + r.number)
      .digest("hex");
    return {
      competition: "KANGAROO" as const,
      category: PLAYBOOK[archetype].label,
      puzzlePatternDescription: r.prompt,
      solvingStrategy: PLAYBOOK[archetype].rules,
      verifiedStepsJson: {
        steps: [],
        socraticHints: [],
        metadata: {
          sourceFile,
          answerKey: r.answer,
          keyPage: r.keyPage,
          extractedExplanation: r.proof,
          grade: r.grade,
          year: r.year,
        },
      },
      archetype,
      trapWarning: PLAYBOOK[archetype].traps,
      sourceType: "KANGAROO_BOOK",
      imageHash,
    };
  });
  if (records.length !== new Set(records.map((r) => r.imageHash)).size)
    throw Error("تكرار مرجع");
  if (!dry && db)
    await db.transaction(async (tx) => {
      for (let i = 0; i < records.length; i += 50)
        await tx
          .insert(referenceExamples)
          .values(records.slice(i, i + 50))
          .onConflictDoNothing({ target: referenceExamples.imageHash });
    });
  console.log(
    dry ? "Validated without database writes" : "Processed book questions",
    records.length,
  );
  return new Set(rows.map((r) => r.digest));
}
async function main() {
  const dry = process.argv.includes("--dry-run");
  const folder =
    process.argv.slice(2).find((a) => !a.startsWith("--")) ?? "./training-data";
  const db = getDb();
  if (!dry && !db) throw new Error("DATABASE_URL غير مضبوط.");
  const files = await walk(folder);
  const origins = new Map<string, string>();
  const book = files.find((f) => parse(f).base === "solutions.json");
  const digests = book ? await importBooks(book, dry) : new Set<string>();
  const tempFolders: string[] = [];
  const images = files.filter((file) =>
    imageExtensions.has(extname(file).toLowerCase()),
  );
  try {
    for (const pdf of files.filter(
      (file) => extname(file).toLowerCase() === ".pdf",
    )) {
      const hash = createHash("sha256")
        .update(await readFile(pdf))
        .digest("hex");
      if (digests.has(hash)) continue;
      digests.add(hash);
      const rendered = await renderPdf(pdf);
      tempFolders.push(rendered.folder);
      for (const image of rendered.images)
        origins.set(
          image,
          parse(pdf).base +
            " · ص " +
            Number(parse(image).name.split("-").pop()),
        );
      images.push(...rendered.images);
    }
    if (!images.length) {
      if (!book) console.log("لم يُعثر على صور أو ملفات PDF للاستيراد.");
      return;
    }
    for (const [index, file] of images.entries()) {
      const normalized = await normalizePuzzleImage(await readFile(file));
      const jsonPath = join(parse(file).dir, `${parse(file).name}.json`);
      let solution: ReturnType<typeof visualSolutionSchema.parse> & {
        metadata?: Record<string, string>;
      };
      if (dry) continue;
      if (!db) throw Error("DATABASE_URL required");
      try {
        solution = visualSolutionSchema.parse(
          JSON.parse(await readFile(jsonPath, "utf8")),
        );
      } catch (e) {
        if ((e as NodeJS.ErrnoException).code !== "ENOENT") throw e;
        solution = await solvePuzzle(normalized, true);
      }
      solution = {
        ...solution,
        metadata: { sourceFile: origins.get(file) ?? parse(file).base },
      };
      const signature = `${solution.competition}: ${solution.category}. ${solution.problemSummary}`;
      const archetype = inferArchetype(signature);
      const embedding = await embedText(signature);
      const imageHash = createHash("sha256")
        .update(normalized.buffer)
        .digest("hex");
      await db
        .insert(referenceExamples)
        .values({
          competition: solution.competition,
          category: solution.category,
          puzzlePatternDescription: solution.problemSummary,
          solvingStrategy: solution.verificationExplanation,
          thumbnailBase64: normalized.base64,
          verifiedStepsJson: solution,
          archetype,
          structuralSignature: signature,
          trapWarning: PLAYBOOK[archetype].traps,
          imageHash,
          embedding: embedding ?? undefined,
        })
        .onConflictDoUpdate({
          target: referenceExamples.imageHash,
          set: {
            competition: solution.competition,
            puzzlePatternDescription: solution.problemSummary,
            solvingStrategy: solution.verificationExplanation,
            verifiedStepsJson: solution,
            structuralSignature: signature,
            trapWarning: PLAYBOOK[archetype].traps,
            embedding: embedding ?? undefined,
          },
        });
      console.log(`[${index + 1}/${images.length}] ${parse(file).base}`);
    }
  } finally {
    await Promise.all(
      tempFolders.map((dir) => rm(dir, { recursive: true, force: true })),
    );
    await closeDb();
  }
  console.log(
    dry
      ? "Validated images " + images.length
      : `تم استيراد ${images.length} مرجعًا.`,
  );
}
main()
  .catch(() => {
    console.error(
      "تعذر استكمال الاستيراد. راجع اتصال قاعدة البيانات والملفات.",
    );
    process.exitCode = 1;
  })
  .finally(closeDb);
