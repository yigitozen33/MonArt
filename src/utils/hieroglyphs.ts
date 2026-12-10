/**
 * Mısır hiyeroglif alfabesi — hediye notu parşömeni (GiftNote) ve sikke canvas'ı (CoinCanvas) ortak kullanır.
 * Kaynak: referans `monart-giftnote.js` customHieroglyphMap ve `monart-lux.js` misirGlyphs / misirGroups (v4).
 *
 * Glif maskesi 6×6 hücreli sprite'tır (referans 1440×780, hücre 240×130 = oran 1.846).
 * `GLYPH_W[k]`: glifin görünür genişliği / hücre yüksekliği (glifler doğal oranlarında dizilir).
 */

export const GLYPH_COLS = 6;
export const GLYPH_ROWS = 6;
/** Hücre genişliği / hücre yüksekliği (240 / 130). */
export const GLYPH_CELL_W = 1.846;

export const GLYPH_W: Record<string, number> = {
  0: 0.354, 1: 0.092, 2: 0.285, 3: 0.362, 4: 0.4, 5: 0.454, 6: 0.254, 7: 0.308, 8: 0.292, 9: 0.331,
  A: 0.654, B: 0.546, C: 0.631, D: 0.285, E: 0.508, F: 0.769, G: 0.423, H: 0.462, I: 0.108, J: 0.154,
  K: 0.808, L: 0.877, M: 0.577, N: 0.815, O: 0.569, P: 0.623, Q: 0.808, R: 0.7, S: 0.654, T: 0.808,
  U: 0.562, V: 0.362, W: 0.477, X: 0.354, Y: 0.4, Z: 1.669,
};

export const GLYPH_ORDER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

/** Türkçe ve Latin aksanlı büyük harfler → glif alfabesindeki taban harf. */
export const TR_FOLD: Record<string, string> = { Ş: "S", Ç: "C", Ğ: "G", İ: "I", Ö: "O", Ü: "U", Â: "A", Î: "I", Û: "U", É: "E", È: "E", Ê: "E", À: "A", Ñ: "N" };

/** Karakter → glif anahtarı (A–Z, 0–9); alfabede yoksa (boşluk dahil) null. */
export function glyphKey(ch: string): string | null {
  const up = ch.toLocaleUpperCase("tr-TR");
  const base = (TR_FOLD[up] || up).normalize("NFD").replace(/[̀-ͯ]/g, "");
  return base in GLYPH_W ? base : null;
}

/** Glifin sprite hücresi. */
export function glyphCell(k: string): { col: number; row: number; w: number } {
  const i = GLYPH_ORDER.indexOf(k);
  return { col: i % GLYPH_COLS, row: Math.floor(i / GLYPH_COLS), w: GLYPH_W[k] };
}

/* ------------------------------------------------------------------ sikke dış bandı (referans v4) */

/** Sikkede en çok çizilen glif sayısı (Mısır isim sınırıyla aynı). */
export const COIN_GLYPH_MAX = 20;

/** Skarabeler arasındaki 4 boşluk (derece, 0 = sağ, saat yönü). Sıra: sol üst, sağ üst, sol alt, sağ alt. */
export const MISIR_GAPS: ReadonlyArray<{ c: number; s: number; top: boolean }> = [
  { c: 220.5, s: 36, top: true },
  { c: 319.5, s: 36, top: true },
  { c: 136.5, s: 42, top: false },
  { c: 43.5, s: 42, top: false },
];

/** Metin → glif anahtarları (alfabede olmayan karakterler, boşluk dahil, atlanır). */
export function textToGlyphs(text: string): string[] {
  return [...String(text || "")].map(glyphKey).filter((k): k is string => !!k);
}

/**
 * Glifleri boşluklara dağıtır. 4 ve daha az glifte sağ üst → sağ alt → sol alt → sol üst sırasıyla birer;
 * fazlasında her boşluğa floor(n/4), artanlar aynı sırayla ilk boşluklara (boşluk başına en çok 5).
 * Okuma saat yönünde kesintisiz akar. Dönüş: [{ gap: MISIR_GAPS indeksi, glyphs }].
 */
export function misirGroups(keys: string[]): Array<{ gap: number; glyphs: string[] }> {
  const n = Math.min(keys.length, COIN_GLYPH_MAX);
  if (!n) return [];
  const TL = 0, TR = 1, BL = 2, BR = 3;
  const order = [TR, BR, BL, TL];
  const counts = [0, 0, 0, 0];
  if (n <= 4) order.slice(0, n).forEach((g) => (counts[g] = 1));
  else {
    const base = Math.floor(n / 4);
    const ext = n % 4;
    order.forEach((g, i) => (counts[g] = base + (i < ext ? 1 : 0)));
  }
  const out: Array<{ gap: number; glyphs: string[] }> = [];
  let i = 0;
  for (const g of order) {
    if (!counts[g]) continue;
    out.push({ gap: g, glyphs: keys.slice(i, i + counts[g]) });
    i += counts[g];
  }
  return out;
}
