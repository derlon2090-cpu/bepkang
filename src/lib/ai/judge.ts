import { z } from "zod";
import { choiceToken } from "./verification";
import { splitQuestion } from "./question-key";
import { digits } from "../kangaroo";
import type { VisualSolution } from "./visual-solver";
import type { Meter } from "./provider-router";

export class BudgetStop extends Error {}
export type Policy = {
  firstAttemptOnly?: boolean;
  expected?: string;
  verify?: (solution: VisualSolution) => void;
  instructions?: string;
  meter?: Meter;
  onFailure?: (reason: string, attempt: number) => void;
  onSuccess?: (attempt: number) => void;
};

function fingerprint(s: VisualSolution) {
  const canonical = (x: string) =>
    digits(x)
      .normalize("NFC")
      .replace(/[×]/g, "*")
      .replace(/−/g, "-")
      .replace(/\s+/g, " ");
  const checks = s.constraintsVerification.map((c) => [
    canonical(c.rule),
    canonical(c.proof),
  ]);
  return JSON.stringify([s.finalAnswer, checks.sort()]);
}

export async function judge(
  question: string,
  policy: Policy,
  attempt: (n: number, feedback: string) => Promise<VisualSolution>,
) {
  const votes = new Set<string>();
  let feedback = "",
    last: unknown;
  const mc = splitQuestion(question);
  if (mc.partial) throw Error("INCOMPLETE");
  const limit = policy.firstAttemptOnly ? 1 : 3;
  for (let n = 1; n <= limit; n++) {
    try {
      const solution = await attempt(n, feedback);
      solution.finalAnswer = choiceToken(question, solution.finalAnswer);
      policy.verify?.(solution);
      if (
        policy.expected !== undefined &&
        solution.finalAnswer !== choiceToken(question, policy.expected)
      )
        throw Error("KEY_CONFLICT");
      if (mc.complete) {
        if (!/^[A-E]$/.test(solution.finalAnswer))
          throw Error("اختر حرفًا من A إلى E");
        const reasons = new Set<string>();
        for (const label of Object.keys(mc.options)) {
          if (label === solution.finalAnswer) continue;
          const proof = solution.constraintsVerification.find(
            (c) => c.rule === "استبعاد " + label,
          )?.proof;
          if (!proof || proof.length < 5 || reasons.has(proof))
            throw Error("قدّم دليلًا مستقلًا لاستبعاد " + label);
          reasons.add(proof);
        }
      }
      if (policy.expected === undefined && !policy.verify) {
        const key = fingerprint(solution);
        if (!votes.has(key)) {
          votes.add(key);
          feedback = "";
          last = Error("DISAGREE");
          continue;
        }
      }
      policy.onSuccess?.(n);
      return solution;
    } catch (error) {
      if (
        error instanceof BudgetStop ||
        (error instanceof Error && error.name === "AbortError")
      )
        throw error;
      last = error;
      feedback =
        error instanceof z.ZodError
          ? "بنية غير صحيحة في " +
            error.issues[0].path.join(".") +
            " · " +
            error.issues[0].message.slice(0, 120)
          : error instanceof SyntaxError
            ? "أعد JSON صالحًا"
            : error instanceof Error
              ? error.message
              : "تعذرت قراءة الحل";
      if (feedback === "KEY_CONFLICT")
        feedback = "الإجابة لا تطابق المفتاح. أعد الحساب وراجع ترتيب الخيارات.";
      policy.onFailure?.(feedback, n);
    }
  }
  if (votes.size) throw Error("DISAGREE");
  throw last;
}
