/**
 * Sepet satırı küçük resmi: konfigüratörün sikke görselleri.
 * Görseller CoinConfigurator'ın IMAGE prop'larıdır; Header (drawer) ve CartPage onlara erişemez.
 * Konfigüratör render olduğunda "prop anahtarı → görsel URL" haritasını localStorage'a yazar,
 * sepet satırı tasarımın seri/cinsiyet/görünüm anahtarıyla haritadan okur.
 */
import { CoinSize, Direction, Finish, Gender, MaterialKey, Series, artworkCandidates, effectiveFinish, isReadyLeftKey } from "./coin";

const STORAGE_KEY = "monart_artwork";

export interface LineDesign {
  series: Series;
  gender: Gender;
  /** Sola bakan tasarımda hazır sol görsel (…Left) kullanılır; yoksa küçük resim yatay aynalanır */
  direction: Direction;
  bust: boolean;
  sarik: boolean;
  material: MaterialKey | null;
  plated: boolean;
  /** Sikke çapı ("Boyut" varyantından); 22 mm'de 22 mm görselleri aranır. Yoksa 32 mm. */
  size?: CoinSize | null;
}

export function saveArtworkMap(map: Record<string, string>): void {
  if (typeof window === "undefined") return;
  try {
    const next = JSON.stringify(map);
    if (window.localStorage.getItem(STORAGE_KEY) !== next) window.localStorage.setItem(STORAGE_KEY, next);
  } catch {
    /* private mode vb. — küçük resim ürün görseline düşer */
  }
}

function readArtworkMap(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "{}") as Record<string, string>;
  } catch {
    return {};
  }
}

export interface LineThumb {
  src: string;
  /** Sağa bakan görsel sola bakan tasarımda `transform: scaleX(-1)`; hazır sol görselde false */
  mirrored: boolean;
}

/** Sepet/sipariş satırı küçük resmi: önce tasarıma uyan sikke görseli, yoksa yedek (ürün) görseli. */
export function lineThumbFor(design: LineDesign | null, fallback: string | null): LineThumb | null {
  const hit = design && findDesignArtwork(design);
  if (hit) return { src: hit.src, mirrored: design!.direction === "left" && !isReadyLeftKey(hit.key) };
  return fallback ? { src: fallback, mirrored: false } : null;
}

export const MIRROR_STYLE = { transform: "scaleX(-1)" };

/** Tasarıma uyan sikke görseli ve prop anahtarı (sola bakan tasarımda önce hazır sol görsel); yoksa null. */
function findDesignArtwork(design: LineDesign): { key: string; src: string } | null {
  const map = readArtworkMap();
  // Materyal bilinmiyorsa altın görünüm (22K ve kaplamalı gümüş/14K ile aynı).
  const finish: Finish = design.material ? effectiveFinish(design.material, design.plated) : "gold";
  const keys = artworkCandidates(design.series, design.gender, finish, design.bust, design.sarik, design.size ?? "32", design.direction);
  for (const key of keys) {
    if (map[key]) return { key, src: map[key] };
  }
  return null;
}
