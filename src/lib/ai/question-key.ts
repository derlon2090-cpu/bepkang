import { createHash } from "node:crypto";
import { digits } from "../kangaroo";

// Preserve arithmetic signs, decimals, superscripts and the order of the words.
export function stemKey(input: string) {
  const text = digits(input)
    .normalize("NFC")
    .replace(/[ـً-ْ\u200e\u200f]/g, "")
    .replace(/^(?:(?:السؤال|Question)\s*)?\d{1,2}\s*[-_.)]\s+(?=[\p{L}])/iu, "")
    .replace(/[؟?]\s*$/, "")
    .replace(/(\d)\s+(?=\d)/g, "$1_")
    .replace(/\s+/g, "")
    .trim();
  return text.length >= 20
    ? createHash("sha256").update(text).digest("hex")
    : "";
}

export function splitQuestion(input: string) {
  const text = digits(input);
  const markers = Array.from(
    text.matchAll(/(?:^|\s)(?:\(([A-E])\)|([A-E])[).:])/g),
  );
  const first = markers[0];
  const stem = first ? text.slice(0, first.index).trim() : text;
  const labels = markers.map((m) => m[1] || m[2]);
  const complete = labels.length === 5 && new Set(labels).size === 5;
  const options: Record<string, string> = {};
  if (complete)
    markers.forEach((m, i) => {
      options[labels[i]] = text
        .slice(m.index! + m[0].length, markers[i + 1]?.index)
        .trim();
    });
  return { stem, complete, options, partial: markers.length > 0 && !complete };
}

export function bookMetadata(prompt: string) {
  const text = digits(prompt).replace(
    /^.*?\bpoints?(?:\s+problems)?\s+(?=\d{1,2}\s*[-_(.)])/i,
    "",
  );
  const bilingual = text.split(/\s+\d{1,2}\s*[-_.()]\s*(?=[A-Za-z])/);
  const stems = bilingual
    .map((part) => stemKey(splitQuestion(part).stem))
    .filter(Boolean);
  const stripped = text
    .replace(/\(\s*\)([A-E])/g, "($1)")
    .replace(/\s*[:.]\s*$/, "");
  const row = stripped.match(
    /\(E\)\s*\(D\)\s*\(C\)\s*\(B\)\s*\(A\)\s+(-?\d+(?:[.٫]\d+)?%?)\s+(-?\d+(?:[.٫]\d+)?%?)\s+(-?\d+(?:[.٫]\d+)?%?)\s+(-?\d+(?:[.٫]\d+)?%?)\s+(-?\d+(?:[.٫]\d+)?%?)$/,
  );
  const paired = stripped.match(
    /\(E\)\s*(-?\d+(?:[.٫]\d+)?%?)\s*\(D\)\s*(-?\d+(?:[.٫]\d+)?%?)\s*\(C\)\s*(-?\d+(?:[.٫]\d+)?%?)\s*\(B\)\s*(-?\d+(?:[.٫]\d+)?%?)\s*\(A\)\s*(-?\d+(?:[.٫]\d+)?%?)$/,
  );
  const values = (row ?? paired)
    ?.slice(1)
    .reverse()
    .map((v) => v.replace("٫", "."));
  return { stems, options: values && new Set(values).size === 5 ? values : [] };
}
