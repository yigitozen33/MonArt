/**
 * Hediye notu parşömeni — Roma ve Osmanlı yazısının önizleme metni (saf yardımcılar).
 * Siparişe müşterinin yazdığı metin gider; buradaki dönüşümler yalnız kağıttaki görünüm içindir.
 */
import { toRoman, type Series } from "./coin";

/** Bir kelime kağıtta en çok bu kadar karakter; daha uzunu boşlukla bölünür. */
export const WORD_MAX = 15;
/** Roma rakamıyla yazılabilen en büyük sayı; daha büyük rakam dizileri parçalara ayrılır. */
const ROMAN_MAX = 3999;

/** "2026" → "MMXXVI"; Roma rakamına sığmayan uzun diziler noktayla ayrılır: "123456" → "MCCXXXIV.LVI". Sıfır yazılmaz. */
function romanDigits(run: string): string {
  const parts: string[] = [];
  for (let i = 0; i < run.length; ) {
    const len = run.length - i < 4 || Number(run.slice(i, i + 4)) <= ROMAN_MAX ? 4 : 3;
    const roman = toRoman(Number(run.slice(i, i + len)));
    if (roman) parts.push(roman);
    i += len;
  }
  return parts.join(".");
}

/** WORD_MAX'tan uzun kelimeyi parçalar; parça içinde nokta varsa noktadan sonra, yoksa WORD_MAX'ta keser. */
function splitWord(word: string): string[] {
  const out: string[] = [];
  let rest = [...word];
  while (rest.length > WORD_MAX) {
    const dot = rest.lastIndexOf(".", WORD_MAX - 1);
    const cut = dot > 0 ? dot + 1 : WORD_MAX;
    out.push(rest.slice(0, cut).join(""));
    rest = rest.slice(cut);
  }
  out.push(rest.join(""));
  return out;
}

/** Kağıtta gösterilecek metin: Roma'da rakamlar Roma rakamı olur, iki yazıda da uzun kelimeler bölünür. */
export function parchmentText(text: string, civ: Series): string {
  const t = civ === "roma" ? text.replace(/\d+/g, romanDigits) : text;
  return t.split(/\s+/).filter(Boolean).flatMap(splitWord).join(" ");
}
