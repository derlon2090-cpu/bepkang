import { clean } from "../sources";
import { digits } from "../kangaroo";
export const exactText = (s: string) =>
  digits(s)
    .normalize("NFC")
    .replace(/[ـً-ْ\u200e\u200f]/g, "")
    .replace(/\s+/g, " ");
export function normalize(s: string) {
  return clean(s)
    .toLowerCase()
    .replace(/[إآأ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}
export function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++)
    h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
export function features(s: string) {
  return [
    ...new Set(
      normalize(s)
        .split(" ")
        .filter((w) => w.length > 1 || /^\d$/.test(w))
        .map(hash),
    ),
  ];
}
export function fingerprints(s: string) {
  const text = normalize(s).replace(/ /g, "");
  const hashes: number[] = [];
  for (let i = 0; i <= text.length - 12; i += 1)
    hashes.push(hash(text.slice(i, i + 12)));
  return hashes;
}
export const archiveId = (grade: string, year: number, n: number) =>
  grade + "/" + year + "/" + n;
