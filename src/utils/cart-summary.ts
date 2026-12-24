/**
 * Sepet satırı özeti: kişiselleştirilmiş sikke satırının opsiyon değerlerinden
 * referanstaki "Seri · Cinsiyet · Materyal" başlığını ve "Ön: … · Arka: …" meta satırını türetir.
 * Opsiyonlar admin'deki adlarıyla gelir; eşleme OPTION_CONTRACT anahtar kelimeleriyle yapılır.
 */
import type { IkasOrderLineItem, IkasOrderLineItemOption } from "@ikas/bp-storefront";
import { OPTION_CONTRACT as K, findOption, findOptions } from "./ikas-options";
import { Gender, Series, materialFromLabel, normalizeKey, sizeFromLabel } from "./coin";
import type { LineDesign } from "./coin-thumbs";

export interface CartSummaryTexts {
  /** "Ön" */
  frontLabel: string;
  /** "Arka" */
  backLabel: string;
  /** Kaplama işaretliyse başlığa eklenir: "22 Ayar Altın Kaplama" */
  platingLabel: string;
  /** Detay listesinde işaretli CHECKBOX değeri: "Evet" */
  yesText?: string;
  /** Detay listesinde FILE sayısının yanına: "dosya" */
  filesText?: string;
  /** 22 mm meta satırı (referans v4): "Ø 22 mm · Tek yüz" */
  singleFaceText?: string;
  /** 22 mm meta satırı: "Ø 22 mm · Çift yüz" */
  doubleFaceText?: string;
}

export interface CartLineSummary {
  /** Kişiselleştirme opsiyonu olan (sikke) satır mı */
  isCustom: boolean;
  /** Ürün adı (satır üstünde küçük etiket) */
  productName: string;
  /** "Roma · Bay · 14 Ayar Altın · 22 Ayar Altın Kaplama" ya da opsiyonsuz satırda ürün adı */
  title: string;
  /** Meta parçaları: ["Ön: IMPERATOR · XIX·VIII·XCVII", "Arka: Osmanlı · AYŞE · Sola Bakan Profil"]; 22 mm'de ["Ø 22 mm · Tek yüz"].
      Eski (v2/v3) siparişlerde zincir opsiyonu doluysa "Zincir Uzunluğu: 55 cm" de eklenir. */
  faces: string[];
  /** Opsiyonsuz satırda varyant değerleri ("14 Ayar Altın") */
  variantText: string;
  /** Tüm dolu opsiyonlar, okunur biçimde */
  details: Array<{ label: string; value: string }>;
  /** 1. yüzün görsel anahtarı (sikke küçük resmi için); opsiyonsuz satırda null */
  design: LineDesign | null;
}

const isTrue = (v: string | null | undefined) => (v ?? "").trim().toLowerCase() === "true";

/** Opsiyonun okunur değerleri (CHOICE adı, metin); boşlar atlanır. */
function optionValues(opt: IkasOrderLineItemOption | undefined): string[] {
  if (!opt) return [];
  return (opt.values ?? [])
    .map((v) => (v.name ?? v.value ?? "").trim())
    .filter((v) => v.length > 0);
}

function firstValue(opt: IkasOrderLineItemOption | undefined): string {
  return optionValues(opt)[0] ?? "";
}

function isChecked(opt: IkasOrderLineItemOption | undefined): boolean {
  return !!opt && (opt.values ?? []).some((v) => isTrue(v.value) || isTrue(v.name));
}

function seriesKey(value: string): Series | null {
  const n = normalizeKey(value);
  if (n.includes("roma")) return "roma";
  if (n.includes("osman")) return "osmanli";
  if (n.includes("misir")) return "misir";
  return null;
}

function genderKey(value: string): Gender {
  const n = normalizeKey(value);
  return /bayan|kadin|female/.test(n) ? "F" : "M";
}

/** CHOICE değeri "yok" anlamındaysa false (Büstsüz, Açık Baş …); boşsa varsayılan açık. */
function isOn(value: string, offWords: RegExp): boolean {
  return !value || !offWords.test(normalizeKey(value));
}

function joinParts(parts: string[], sep = " · "): string {
  return parts.filter((p) => p && p.trim().length > 0).join(sep);
}

/** Bir yüzün seri / cinsiyet / isim / tarih değerleri. */
function faceValues(options: IkasOrderLineItemOption[], prefix: string) {
  return {
    series: firstValue(findOption(options, prefix, K.series)),
    gender: firstValue(findOption(options, prefix, K.gender)),
    name: firstValue(findOption(options, prefix, K.name)),
    date: firstValue(findOption(options, prefix, K.date)),
    roman: firstValue(findOption(options, prefix, K.roman)),
    direction: firstValue(findOption(options, prefix, K.direction)),
  };
}

/** Portre yönü değeri sola bakan profil mi ("Sola Bakan Profil"). */
function isLeft(value: string): boolean {
  return normalizeKey(value).includes("sola");
}

/** Detay listesindeki tek opsiyonun okunur değeri; boşsa "". */
function detailValue(opt: IkasOrderLineItemOption, texts: CartSummaryTexts): string {
  if (opt.type === "CHECKBOX") return isChecked(opt) ? texts.yesText ?? "" : "";
  if (opt.type === "FILE") {
    const count = (opt.values ?? []).filter((v) => (v.value ?? "").trim()).length;
    return count ? joinParts([String(count), texts.filesText ?? ""], " ") : "";
  }
  return optionValues(opt).join(", ");
}

export function summarizeLine(item: IkasOrderLineItem, texts: CartSummaryTexts): CartLineSummary {
  const options = item.options ?? [];
  const productName = item.variant?.name ?? "";
  const variantText = joinParts(
    (item.variant?.variantValues ?? [])
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((v) => v.variantValueName ?? ""),
  );

  const details = options
    .map((opt) => ({ label: opt.name, value: detailValue(opt, texts) }))
    .filter((d) => d.value.length > 0);

  const front = faceValues(options, K.face1);
  const isCustom = !!front.series;

  if (!isCustom) {
    return { isCustom, productName, title: productName, faces: [], variantText, details, design: null };
  }

  const plated = findOptions(options, K.plating).some(isChecked);
  // Boyut "Boyut" varyantından gelir (referans v4: 22 / 26 / 32 mm); varyant yoksa 32 mm.
  const variantValues = item.variant?.variantValues ?? [];
  const size = variantValues.map((v) => sizeFromLabel(v.variantValueName)).find((x) => !!x) ?? null;
  const is22 = size === "22";
  const series = seriesKey(front.series);
  const design: LineDesign | null = series
    ? {
        series,
        gender: genderKey(front.gender),
        direction: isLeft(front.direction) ? "left" : "right",
        bust: isOn(firstValue(findOption(options, K.face1, K.bust)), /bustsuz|yok|hayir/),
        sarik: isOn(firstValue(findOption(options, K.face1, K.sarik)), /acik|sariksiz|yok/),
        material: materialFromLabel(variantText),
        plated,
        size,
      }
    : null;
  // Başlıkta boyut yok (referans v4: "<seri> · <cinsiyet> · <materyal>"); 22 mm'de çap meta satırında yazılır.
  const titleVariant = joinParts(
    variantValues
      .slice()
      .sort((a, b) => a.order - b.order)
      .filter((v) => !sizeFromLabel(v.variantValueName))
      .map((v) => v.variantValueName ?? ""),
  );
  const title = joinParts([front.series, front.gender, titleVariant, plated ? texts.platingLabel : ""]);

  const backOn = isChecked(findOption(options, K.backFace));
  // Görseller sağa bakar; yalnız sola bakan yüzde yön yazılır (değer admin'deki opsiyon adı).
  // 22 mm'de isim/tarih yok: meta "Ø 22 mm · Tek yüz / Çift yüz" (referans v4); metnin tamamı prop'tan gelir.
  const faces = is22
    ? [(backOn ? texts.doubleFaceText : texts.singleFaceText) ?? ""].filter(Boolean)
    : [`${texts.frontLabel}: ${joinParts([front.name, front.roman || front.date, isLeft(front.direction) ? front.direction : ""]) || "—"}`];
  if (!is22 && backOn) {
    const back = faceValues(options, K.face2);
    // Arka yüzün seri/cinsiyeti öndekinden farklıysa onları da yaz; isim/tarih yoksa "—".
    const differs = back.series !== front.series || back.gender !== front.gender;
    const backHead = differs ? [back.series, back.gender] : [];
    faces.push(`${texts.backLabel}: ${joinParts([...backHead, back.name, back.roman || back.date, isLeft(back.direction) ? back.direction : ""]) || "—"}`);
  }
  // Zincir seçimi v4'te kalktı; yalnız eski siparişlerde opsiyon doluysa yazılır.
  const chainOpt = findOption(options, K.chain);
  const chain = firstValue(chainOpt);
  if (chainOpt && chain) faces.push(`${chainOpt.name}: ${chain}`);
  // Hediye notunun yalnız parşömeni yazılır; not metni siparişte görünür. Kese ve testiden yalnız seçileni doludur.
  for (const key of [K.parchment, K.pouch, K.testi]) {
    const opt = findOption(options, key);
    const value = firstValue(opt);
    if (opt && value) faces.push(`${opt.name}: ${value}`);
  }

  return { isCustom, productName, title, faces, variantText, details, design };
}

/** Sepette verilen ürünün, verilen materyaldeki (ör. gümüş) sikke adedi; silinmiş satırlar sayılmaz. */
export function cartMaterialCount(
  lines: IkasOrderLineItem[] | null | undefined,
  productId: string,
  material: ReturnType<typeof materialFromLabel>,
): number {
  let n = 0;
  for (const item of lines ?? []) {
    if (item.deleted || item.variant?.productId !== productId) continue;
    const values = item.variant?.variantValues ?? [];
    if (values.some((v) => materialFromLabel(v.variantValueName) === material)) n += item.quantity;
  }
  return n;
}
