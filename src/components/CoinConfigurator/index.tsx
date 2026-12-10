import { useCallback, useEffect, useMemo, useRef, useState } from "preact/hooks";
import {
  IkasProduct,
  IkasProductVariant,
  IkasImage,
  cartStore,
  getDefaultSrc,
  getSrc,
  getDisplayedProductVariantTypes,
  getSelectedProductVariant,
  selectVariantValue,
  getProductVariantFinalPrice,
  getProductVariantFormattedFinalPrice,
  getProductOptionSet,
  setOptionRealPrices,
  hasValidProductOptionSetValues,
  initProductOptionSetValues,
  addItemToCart,
  saveCouponCode,
  formatCurrency,
  Router,
} from "@ikas/bp-storefront";
import { Props } from "./types";
import { useSectionTheme, cx } from "../../utils/theme-mode";
import { SLOT, slotVar } from "../../theme-tokens";
import { uploadOptionFiles } from "../../utils/option-file-upload";
import {
  FaceKey,
  FaceState,
  MaterialKey,
  Series,
  CoinSize,
  SIZES,
  MATERIALS,
  SERIES_RULES,
  defaultFace,
  platingAllowed,
  effectiveFinish,
  is22kLook,
  artworkCandidates,
  reverseCandidates,
  isReadyLeftKey,
  materialFromLabel,
  sizeFromLabel,
  normalizeKey,
  dateToRoman,
  parseDesignQuery,
  DESIGN_PARAM_KEYS,
} from "../../utils/coin";
import { OPTION_CONTRACT, allOptions, findOption, findOptions, setChoiceByKeywords, setCheckbox, setText, isFile, optionExtraPrice } from "../../utils/ikas-options";
import type { IkasProductOption } from "@ikas/bp-storefront";
import { saveArtworkMap } from "../../utils/coin-thumbs";
import CoinCanvas from "../../sub-components/CoinCanvas";
import FaceDesigner from "../../sub-components/FaceDesigner";
import SealModal from "../../sub-components/SealModal";
import DirectionInfoModal from "../../sub-components/DirectionInfoModal";
import PhotoGuideModal from "../../sub-components/PhotoGuideModal";
import GiftNote, { GiftNoteTexts, GiftNoteValue } from "../../sub-components/GiftNote";
import InfoCallout from "../../sub-components/InfoCallout";
import { FlipIcon, TrashIcon } from "../../sub-components/Icons";

type GiftMode = "self" | "gift" | "redeem";
const GIFT_CODE_RE = /^MONETARTS-[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/;
const FLIP_MS = 280;
/** Sikke görseli prop anahtarları: romaMGold, osmanliFSilverNosarik, misirMGoldLeft22 … */
const ARTWORK_KEY_RE = /^(roma|osmanli|misir)[MF](Gold|Silver)(Nobust|Nosarik)?(Left)?(22)?$/;

/** Gündüz metin renkleri: Day şemasındaki "Configurator/Day …" slot'ları (styles.css `.cfg:not(.mon-night)`). */
function dayTextVars(): Record<string, string> {
  const pairs: Array<[string, string, string]> = [
    ["--cfg-day-text", SLOT.cfgDayText, "#1A1105"],
    ["--cfg-day-text-2", SLOT.cfgDayTextSecondary, "#4A360A"],
    ["--cfg-day-soft", SLOT.cfgDayTextSoft, "#5A4A22"],
    ["--cfg-day-label", SLOT.cfgDayLabel, "#6D5210"],
    ["--cfg-day-em", SLOT.cfgDayEmphasis, "#573F0C"],
    ["--cfg-day-faint", SLOT.cfgDayFaint, "#30281A"],
  ];
  const out: Record<string, string> = {};
  for (const [name, slot, fallback] of pairs) out[name] = slotVar(slot, fallback) || fallback;
  return out;
}

/** Güven satırı: baştaki simge (harf/rakam içermeyen ilk parça) altın <b> olur (referans v4). */
function trustParts(text: string) {
  const m = /^(\S+)\s+([\s\S]*)$/.exec(text);
  if (!m || /[\p{L}\p{N}]/u.test(m[1])) return text;
  return (
    <>
      <b className="cfg__trust-icon">{m[1]}</b> {m[2]}
    </>
  );
}

interface MaterialCard {
  key: MaterialKey;
  name: string;
  price: string | null;
  spec: string;
  variantValue?: { id: string; name: string; variantTypeId: string; colorCode: string | null; thumbnailImageId: string | null };
}

function imgSrc(img: IkasImage | null | undefined): string | null {
  return img ? getDefaultSrc(img) : null;
}

/** Üründe "Boyut" varyantı varsa sunulan çaplar (referans v4: 22 / 26 / 32 mm); yoksa boş. */
function productSizes(product: IkasProduct | null | undefined): CoinSize[] {
  if (!product) return [];
  const found = new Set<CoinSize>();
  for (const v of product.variants ?? []) {
    for (const vv of v.variantValues ?? []) {
      const s = sizeFromLabel(vv.name);
      if (s) found.add(s);
    }
  }
  return SIZES.filter((s) => found.has(s));
}

/** Materyal (ve boyut varyantı varsa çap) ile eşleşen varyant. `size` null ise yalnız materyale bakılır. */
function variantFor(product: IkasProduct, key: MaterialKey, size: CoinSize | null): IkasProductVariant | undefined {
  const matches = product.variants.filter((v) => v.variantValues?.some((vv) => materialFromLabel(vv.name) === key));
  if (!size) return matches[0];
  return matches.find((v) => v.variantValues?.some((vv) => sizeFromLabel(vv.name) === size)) ?? matches[0];
}

/** Materyal + boyut varyantını seçer (her varyant tipinde ilgili değer, URL değişmeden). */
function selectVariantFor(product: IkasProduct, key: MaterialKey, size: CoinSize | null): void {
  const target = variantFor(product, key, size);
  const ids = new Set((target?.variantValues ?? []).map((vv) => vv.id));
  for (const vt of getDisplayedProductVariantTypes(product)) {
    const dvv =
      vt.displayedVariantValues.find((d) => ids.has(d.variantValue.id)) ??
      vt.displayedVariantValues.find((d) => materialFromLabel(d.variantValue.name) === key || (!!size && sizeFromLabel(d.variantValue.name) === size));
    if (dvv) selectVariantValue(product, dvv.variantValue, true);
  }
}

/** Kaplama opsiyonu: 14K'da adında "14" geçen, gümüşte geçmeyen opsiyonlar arasından en ucuzu (referans v4'te
    24 ayar kaplama her materyalde ücretsiz; admin'de fiyat 0 olunca ücretsiz görünür). Materyale uyan opsiyon yoksa
    tüm opsiyonların en ucuzu. Gümüşte 14K opsiyonu yalnız ucuz diye seçilmez; sipariş satırına yanlış ad yazılır. */
function pickPlating(opts: IkasProductOption[], material: MaterialKey): IkasProductOption | undefined {
  if (!opts.length) return undefined;
  const is14 = (o: IkasProductOption) => /\b14\b|14k/.test(normalizeKey(o.name));
  const cheapest = (list: IkasProductOption[]) => list.reduce<IkasProductOption | undefined>((a, o) => (!a || (o.price ?? 0) < (a.price ?? 0) ? o : a), undefined);
  const matching = opts.filter((o) => (material === "14k" ? is14(o) : !is14(o)));
  return cheapest(matching) ?? cheapest(opts);
}

/** Tek varyantın fiyatı (+ 2. yüz açıksa o varyant üzerinden hesaplanan 2. yüz farkı); varyant yoksa null. */
function cardPrice(product: IkasProduct | null | undefined, key: MaterialKey, size: CoinSize | null, backOpt: IkasProductOption | undefined, withBack: boolean): string | null {
  const v = product ? variantFor(product, key, size) : undefined;
  if (!v) return null;
  const base = getProductVariantFinalPrice(v);
  const code = v.prices?.[0]?.currency ?? "TRY";
  const sym = v.prices?.[0]?.currencySymbol ?? "₺";
  if (!withBack || !backOpt) return getProductVariantFormattedFinalPrice(v);
  return formatCurrency(base + optionExtraPrice(backOpt, code, base), code, sym);
}

export function CoinConfigurator(props: Props) {
  const {
    product,
    giftProduct,
    photoGuideImage,
    glyphGuideImage,
    eyebrow = "✦ Atölye ✦",
    title = "Kendi mirasını",
    titleAccent = "tasarla.",
    description = "",
    descriptionMobile = "",
    titleAsH1 = false,
    faceFrontLabel = "1. Yüz Görünümü",
    faceBackLabel = "2. Yüz Görünümü",
    flipLabel = "Yüzü Çevir",
    clearLabel = "Temizle",
    previewNote = "Önizleme",
    priceLabel = "Toplam Fiyat",
    priceSub = "",
    priceUnavailableText = "",
    step1Title = "Malzemeni",
    step1TitleAccent = "seç",
    step1Hint = "",
    materialSilverName = "925 Ayar Gümüş",
    material14kName = "14 Ayar Altın",
    material22kName = "22 Ayar Altın",
    specSilver = "",
    spec14k = "",
    spec22k = "",
    coinDiameter = "",
    coinDiameter26 = "",
    coinDiameter22 = "",
    specSilver26 = "",
    spec14k26 = "",
    spec22k26 = "",
    specSilver22 = "",
    spec14k22 = "",
    spec22k22 = "",
    specNote = "",
    chainNote = "",
    sizeLabel = "Boyut",
    size22Title = "22 mm",
    size22Sub = "",
    size26Title = "26 mm",
    size26Sub = "",
    size32Title = "32 mm",
    size32Sub = "",
    platingTitle = "24 Ayar Altın Kaplama",
    platingDescSilver = "",
    platingDesc14k = "",
    platingFreeText = "Ücretsiz",
    platingInfoAria = "Kaplama bakımı hakkında bilgi",
    plateCareTitle = "Kaplama Bakımı",
    plateCareBody = "Takınızda kullanılan yüksek mikronlu altın kaplama, zamanla ve tene temas ettikçe doğal bir patinaya dönüşebilir. Ürünlerimizin üzerindeki altın vermeil / kaplama katmanının ömrünü uzatmak için takınızı parfüm, krem, deniz suyu ve sert kimyasallardan uzak tutmanızı öneririz.",
    calloutCloseLabel = "Kapat",
    materialMissingText = "",
    step2Title = "1. Yüzü",
    step2TitleAccent = "tasarla",
    step2Hint = "",
    step3Title = "2. Yüzü",
    step3TitleAccent = "tasarla",
    step3Hint = "",
    backToggleText = "2. Yüzü Kişiselleştir",
    backToggleDesc = "",
    faceDividerText = "✦ 2. Yüz Tasarımı ✦",
    photoTooLargeToast = "Fotoğraf 5 MB'tan büyük olamaz.",
    photoUploadErrorToast = "Fotoğraflar yüklenemedi, lütfen tekrar deneyin.",
    photoTypeToast = "Yalnızca JPG veya PNG yükleyebilirsiniz.",
    consentMissingToast = "",
    dirModalTitle = "",
    dirModalLead = "",
    dirModalKicker = "",
    dirModalSub = "",
    dirClause1Title = "",
    dirClause1Text = "",
    dirClause2Title = "",
    dirClause2Text = "",
    dirClause3Title = "",
    dirClause3Text = "",
    dirClause4Title = "",
    dirClause4Text = "",
    dirModalCloseLabel = "Kapat",
    noteLabel = "Sipariş Notu",
    noteOptional = "",
    notePlaceholder = "",
    step4Title = "Siparişini",
    step4TitleAccent = "tamamla",
    step4Hint = "",
    styleTestLabel = "Bir testi beğenin",
    styleTestImage1,
    styleTestImage2,
    styleTestImage3,
    styleTestAlt1 = "Seçenek 1",
    styleTestAlt2 = "Seçenek 2",
    styleTestAlt3 = "Seçenek 3",
    sumMaterial = "Materyal",
    sumFront = "1. Yüz",
    sumBack = "2. Yüz",
    sumTotal = "Toplam",
    addToCartText = "Keseye At ✦",
    addingText = "Ekleniyor…",
    productMissingText = "",
    optionErrorText = "",
    cartErrorText = "",
    addedToast = "",
    trust1 = "",
    trust2 = "",
    trust3 = "",
    trust4 = "",
    trust4Line2 = "",
    showGiftMode = true,
    giftSelfText = "Kendim İçin Tasarla",
    giftGiftText = "Miras Hediye Et",
    giftRedeemText = "Mirası Teslim Al",
    giftIntro = "",
    giftChooseLabel = "",
    giftAddText = "Hediye Sertifikası Satın Al ✦",
    giftAddedToast = "",
    giftMissingText = "",
    redeemIntro = "",
    redeemPlaceholder = "MONETARTS-XXXX-XXXX-XXXX",
    redeemButton = "Onayla",
    redeemOkText = "",
    redeemErrText = "",
    redeemAppliedLabel = "",
    redeemFailedToast = "",
    redeemUsedText = "",
    redeemUsedToast = "",
    sealTitle = "",
    sealText = "",
    sealCancel = "",
    sealConfirm = "",
    pgTitle = "",
    pgIntro = "",
    pgCaption = "",
    pgBody = "",
    pgImageAlt = "",
    pgCancel = "İptal",
    pgConfirm = "Devam",
    optFace1 = OPTION_CONTRACT.face1,
    optFace2 = OPTION_CONTRACT.face2,
    optSeries = OPTION_CONTRACT.series,
    optGender = OPTION_CONTRACT.gender,
    optDirection = OPTION_CONTRACT.direction,
    optBust = OPTION_CONTRACT.bust,
    optSarik = OPTION_CONTRACT.sarik,
    optName = OPTION_CONTRACT.name,
    optDate = OPTION_CONTRACT.date,
    optRoman = OPTION_CONTRACT.roman,
    optPhotos = OPTION_CONTRACT.photos,
    optBackFace = OPTION_CONTRACT.backFace,
    optPlating = OPTION_CONTRACT.plating,
    optConsent = OPTION_CONTRACT.consent,
    optNote = OPTION_CONTRACT.note,
    optGiftNote = OPTION_CONTRACT.giftNote,
    optParchment = OPTION_CONTRACT.parchment,
    showGiftNote = true,
    gnPaperRoma,
    gnPaperOsmanli,
    gnPaperMisir,
    gnGlyphMask,
    anchorId = "atolye",
    backgroundColor = "#FFFFFF",
    closeLabel = "Kapat",
  } = props as Props & { closeLabel?: string };

  const theme = useSectionTheme();
  const Title = titleAsH1 ? "h1" : "h2";

  /* ------------------------------------------------------------ state */
  const [material, setMaterialState] = useState<MaterialKey>("22k");
  /* Boyut (referans v4): varsayılan 32 mm. Ürün "Boyut" varyantı taşımıyorsa yalnız 32 mm (seçim gizli). */
  const [sizeState, setSizeState] = useState<CoinSize>("32");
  const [plated, setPlated] = useState<Record<MaterialKey, boolean>>({ silver: false, "14k": false, "22k": false });
  const [backEnabled, setBackEnabledState] = useState(false);
  const [currentFace, setCurrentFace] = useState<FaceKey>("front");
  const [flipping, setFlipping] = useState(false);
  const [front, setFront] = useState<FaceState>(() => defaultFace("roma", "M"));
  const [back, setBack] = useState<FaceState>(() => defaultFace("osmanli", "F"));
  const [samePhoto, setSamePhoto] = useState(false);
  const [note, setNote] = useState("");
  /* Hediye notu yalnız "Notu Kaydet" ile siparişe gider (referans v3). */
  const [giftNote, setGiftNote] = useState<GiftNoteValue | null>(null);
  /* Hediye notu zorunlu (kullanıcı kararı 07.10.2026): kayıtlı parşömen yoksa sepete eklenmez. */
  const [giftNoteMissing, setGiftNoteMissing] = useState(false);
  const giftNoteRef = useRef<HTMLDivElement>(null);
  const saveGiftNote = useCallback((v: GiftNoteValue | null) => {
    setGiftNote(v);
    if (v) setGiftNoteMissing(false);
  }, []);
  /* "Kaplama Bakımı" bilgi balonu (referans v4): kaplama işaretlenince ya da "i"ye basınca kartın altında açılır.
     `n` her tetiklemede artar ve balonun key'i olur; böylece açık balon baştan başlar. */
  const [plateCallout, setPlateCallout] = useState<{ where: "main" | "gift"; n: number } | null>(null);
  const openPlateCallout = useCallback((where: "main" | "gift") => setPlateCallout((p) => ({ where, n: (p?.n ?? 0) + 1 })), []);
  const closePlateCallout = useCallback(() => setPlateCallout(null), []);
  const plateInfoRef = useRef<HTMLButtonElement>(null);
  const giftPlateInfoRef = useRef<HTMLButtonElement>(null);
  const [dirInfoOpen, setDirInfoOpen] = useState(false);
  /* Portre yönü penceresi balondaki "Tarihçeyi oku →" ile açılır (referans v4); kapanınca odak o yüzün "i"sine döner. */
  const dirInfoOpener = useRef<HTMLElement | null>(null);
  const openDirInfo = useCallback((opener: HTMLElement | null) => {
    dirInfoOpener.current = opener;
    setDirInfoOpen(true);
  }, []);
  const closeDirInfo = useCallback(() => setDirInfoOpen(false), []);
  const [giftMode, setGiftMode] = useState<GiftMode>("self");
  const [redeemInput, setRedeemInput] = useState("");
  const [redeemCode, setRedeemCode] = useState<string | null>(null);
  const [redeemMsg, setRedeemMsg] = useState<{ ok: boolean; text: string } | null>(null);
  /* Sertifikalı tasarım keseye eklenince kod tüketilir; alan kapanır (referans v4 consumeRedemption). */
  const [redeemUsed, setRedeemUsed] = useState(false);
  const [consentMissing, setConsentMissing] = useState<Record<FaceKey, boolean>>({ front: false, back: false });
  /* Stil testi yalnız görsel: seçim siparişe yazılmaz (referanstaki gibi). */
  const [styleOpt, setStyleOpt] = useState(0);
  const [sealOpen, setSealOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideResolver = useRef<((ok: boolean) => void) | null>(null);
  const [adding, setAdding] = useState(false);
  const [optionsLoaded, setOptionsLoaded] = useState(false);
  const [giftOptionsLoaded, setGiftOptionsLoaded] = useState(false);
  /* Toast metni kapanış geçişi boyunca kalır; görünürlük ayrı (referans v4: opaklık + kayma .3s, 2400 ms). */
  const [toast, setToast] = useState<string | null>(null);
  const [toastShow, setToastShow] = useState(false);
  /* Her gösterimde metin yeni bir düğüm olarak eklenir; aynı metin üst üste gelse de canlı bölge yeniden duyurur. */
  const [toastN, setToastN] = useState(0);
  const toastTimer = useRef<number | undefined>(undefined);
  const rootRef = useRef<HTMLElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const frontStepRef = useRef<HTMLElement>(null);
  const backStepRef = useRef<HTMLElement>(null);
  const addBtnRef = useRef<HTMLButtonElement>(null);

  const showToast = useCallback((msg: string) => {
    if (!msg) return;
    setToast(msg);
    setToastN((n) => n + 1);
    setToastShow(true);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToastShow(false), 2400);
  }, []);

  /* ------------------------------------------------------------ ürün / opsiyon yükleme */
  useEffect(() => {
    if (!product) return;
    let cancelled = false;
    getProductOptionSet(product)
      .then(() => {
        if (cancelled) return;
        setOptionRealPrices(product);
        setOptionsLoaded(true);
      })
      .catch(() => setOptionsLoaded(true));
    // Ürünün seçili varyantından başlangıç materyalini al
    const sel = getSelectedProductVariant(product);
    const key = sel?.variantValues?.map((vv) => materialFromLabel(vv.name)).find((k): k is MaterialKey => !!k);
    if (key) setMaterialState(key);
    /* Boyut her zaman 32 mm ile başlar (referans v4 APP.size '32'); ikas'ın varsayılan seçili varyantı
       (genelde ilk varyant, ör. 22 mm) arayüzle çelişmesin diye varyant 32 mm'ye çekilir. */
    setSizeState("32");
    if (productSizes(product).includes("32")) {
      const sz = sel?.variantValues?.map((vv) => sizeFromLabel(vv.name)).find((k): k is CoinSize => !!k);
      if (sz !== "32") selectVariantFor(product, key ?? "22k", "32");
    }
    return () => {
      cancelled = true;
    };
  }, [product?.id]);

  /* Hediye sertifikası ürünü: opsiyon seti varsa (2. Yüz, Kaplama) hediye panelindeki seçimler ona yazılır. */
  useEffect(() => {
    if (!giftProduct) return;
    let cancelled = false;
    setGiftOptionsLoaded(false);
    getProductOptionSet(giftProduct)
      .then(() => {
        if (cancelled) return;
        setOptionRealPrices(giftProduct);
        setGiftOptionsLoaded(true);
      })
      .catch(() => setGiftOptionsLoaded(true));
    return () => {
      cancelled = true;
    };
  }, [giftProduct?.id]);

  const options = useMemo(() => (optionsLoaded ? allOptions(product) : []), [product, optionsLoaded]);
  /* Kaplama: admin'de birden fazla "Kaplama" opsiyonu olabilir (ör. 14K için ücretsiz ayrı opsiyon).
     Seçim `pickPlating`: materyale uyan (14K'da "14" geçen, gümüşte geçmeyen) opsiyonların en ucuzu. */
  const platingOpts = useMemo(() => findOptions(options, optPlating), [options, optPlating]);
  const backOpt = useMemo(() => findOption(options, optBackFace), [options, optBackFace]);
  const giftOptions = useMemo(() => (giftOptionsLoaded ? allOptions(giftProduct) : []), [giftProduct, giftOptionsLoaded]);
  const giftPlatingOpts = useMemo(() => findOptions(giftOptions, optPlating), [giftOptions, optPlating]);
  const giftBackOpt = useMemo(() => findOption(giftOptions, optBackFace), [giftOptions, optBackFace]);

  /* Boyut: ürün Boyut varyantı taşıyorsa seçilebilir; ürün yokken (editör önizlemesi) tasarım için gösterilir. */
  const sizesOfProduct = useMemo(() => productSizes(product), [product]);
  const hasSizeVariant = sizesOfProduct.length > 0;
  const sizeChoices: CoinSize[] = product ? sizesOfProduct : SIZES;
  const size: CoinSize = sizeChoices.includes(sizeState) ? sizeState : "32";
  const is22 = size === "22";
  /** Varyant seçiminde kullanılacak boyut; ürün boyutsuzsa null (yalnız materyal). */
  const variantSize: CoinSize | null = hasSizeVariant ? size : null;
  const giftVariantSize: CoinSize | null = productSizes(giftProduct).includes(size) ? size : null;

  /* ------------------------------------------------------------ türetilmiş değerler */
  const isPlated = platingAllowed(material) && plated[material];
  const finish = effectiveFinish(material, isPlated);
  const look22k = is22kLook(material, isPlated);
  const variant = product ? getSelectedProductVariant(product) : undefined;
  const currencyCode = variant?.prices?.[0]?.currency ?? "TRY";
  const currencySymbol = variant?.prices?.[0]?.currencySymbol ?? "₺";

  const basePrice = variant ? getProductVariantFinalPrice(variant) : null;
  const platingOpt = pickPlating(platingOpts, material);
  const giftPlatingOpt = pickPlating(giftPlatingOpts, material);
  const platingExtra = basePrice != null && isPlated ? optionExtraPrice(platingOpt, currencyCode, basePrice) : 0;
  const backExtra = basePrice != null && backEnabled ? optionExtraPrice(backOpt, currencyCode, basePrice) : 0;
  const totalPrice = basePrice != null ? basePrice + platingExtra + backExtra : null;
  const totalText = totalPrice != null ? formatCurrency(totalPrice, currencyCode, currencySymbol) : null;
  const platingUnitPrice = platingOpt && basePrice != null ? optionExtraPrice(platingOpt, currencyCode, basePrice) : null;
  const platingPriceText = platingUnitPrice != null && platingUnitPrice > 0 ? `+${formatCurrency(platingUnitPrice, currencyCode, currencySymbol)}` : null;
  /* "Ücretsiz" yalnız ikas tarafında da ücretsizse gösterilir; aksi halde gerçek fiyat yazılır. */
  const platingLabel = platingOpt ? (platingUnitPrice === 0 ? platingFreeText : platingPriceText) : material === "14k" ? platingFreeText : null;
  /* Hediye modunda fiyat sertifika ürününden: varyant + (sertifikada opsiyon varsa) 2. yüz ve kaplama. */
  const giftVariant = giftProduct ? variantFor(giftProduct, material, giftVariantSize) : undefined;
  const giftBase = giftVariant ? getProductVariantFinalPrice(giftVariant) : null;
  const giftCurrency = giftVariant?.prices?.[0]?.currency ?? currencyCode;
  const giftSymbol = giftVariant?.prices?.[0]?.currencySymbol ?? currencySymbol;
  const giftTotal =
    giftBase != null
      ? giftBase + (backEnabled ? optionExtraPrice(giftBackOpt, giftCurrency, giftBase) : 0) + (isPlated ? optionExtraPrice(giftPlatingOpt, giftCurrency, giftBase) : 0)
      : null;
  const giftTotalText = giftTotal != null ? formatCurrency(giftTotal, giftCurrency, giftSymbol) : null;
  const giftPlatingUnit = giftPlatingOpt && giftBase != null ? optionExtraPrice(giftPlatingOpt, giftCurrency, giftBase) : null;
  const giftPlatingLabel = giftPlatingUnit == null ? null : giftPlatingUnit === 0 ? platingFreeText : `+${formatCurrency(giftPlatingUnit, giftCurrency, giftSymbol)}`;
  const backPriceText = backOpt && basePrice != null ? formatCurrency(optionExtraPrice(backOpt, currencyCode, basePrice), currencyCode, currencySymbol) : null;

  const materialNames: Record<MaterialKey, string> = { silver: materialSilverName, "14k": material14kName, "22k": material22kName };
  /* Gramaj ve çap boyuta göre (referans v4 SIZE_SPEC, COIN_DIAMETER). */
  const specsBySize: Record<CoinSize, Record<MaterialKey, string>> = {
    "32": { silver: specSilver, "14k": spec14k, "22k": spec22k },
    "26": { silver: specSilver26, "14k": spec14k26, "22k": spec22k26 },
    "22": { silver: specSilver22, "14k": spec14k22, "22k": spec22k22 },
  };
  const materialSpecs = specsBySize[size];
  const diameterText = size === "22" ? coinDiameter22 : size === "26" ? coinDiameter26 : coinDiameter;

  /* Kart fiyatları: seçili boyutun varyantı; 2. yüz açıkken o varyant üzerinden 2. yüz farkı eklenir (referans v4 updateBackToggleUI). */
  const materialCards: MaterialCard[] = useMemo(() => {
    const cards: MaterialCard[] = [];
    if (product) {
      for (const vt of getDisplayedProductVariantTypes(product)) {
        for (const d of vt.displayedVariantValues) {
          const key = materialFromLabel(d.variantValue.name);
          if (!key || cards.some((c) => c.key === key)) continue;
          cards.push({ key, name: materialNames[key] || d.variantValue.name, price: cardPrice(product, key, variantSize, backOpt, backEnabled), spec: materialSpecs[key], variantValue: d.variantValue });
        }
      }
    }
    if (!cards.length) {
      for (const key of MATERIALS) cards.push({ key, name: materialNames[key], price: null, spec: materialSpecs[key] });
    }
    return cards.sort((a, b) => MATERIALS.indexOf(a.key) - MATERIALS.indexOf(b.key));
  }, [product, variant?.id, variantSize, backOpt, backEnabled, materialSilverName, material14kName, material22kName, materialSpecs.silver, materialSpecs["14k"], materialSpecs["22k"]]);

  /* Hediye kartları: sertifika ürününün varyant fiyatları (+ sertifikada 2. Yüz opsiyonu varsa farkı). */
  const giftCards: MaterialCard[] = materialCards.map((m) => ({
    ...m,
    price: giftProduct ? cardPrice(giftProduct, m.key, giftVariantSize, giftBackOpt, backEnabled) ?? m.price : m.price,
  }));

  /** Yüzün sikke görseli; `readyLeft` → hazır sola bakan görsel, canvas aynalamaz. */
  const artwork = (face: FaceState): { src: string | null; readyLeft: boolean } => {
    const keys = artworkCandidates(face.series, face.gender, finish, face.bust, face.sarik, size, face.direction);
    for (const k of keys) {
      const img = (props as unknown as Record<string, IkasImage | null | undefined>)[k];
      if (img) return { src: getDefaultSrc(img), readyLeft: isReadyLeftKey(k) };
    }
    return { src: null, readyLeft: false };
  };
  // Sepet satırı küçük resimleri için görsel haritasını paylaş (bkz. utils/coin-thumbs.ts).
  useEffect(() => {
    const map: Record<string, string> = {};
    for (const [key, value] of Object.entries(props as unknown as Record<string, unknown>)) {
      if (!ARTWORK_KEY_RE.test(key)) continue;
      const src = imgSrc(value as IkasImage | null | undefined);
      if (src) map[key] = src;
    }
    saveArtworkMap(map);
  }, [props]);

  /* Seri kartı küçük resimleri: 1. yüzde Bay; 2. yüzde referanstaki gibi Roma Bay, Osmanlı ve Mısır Bayan. */
  const thumbs = useMemo<Record<Series, string | null>>(() => {
    const p = props as unknown as Record<string, IkasImage | null | undefined>;
    return { roma: imgSrc(p.romaMGold), osmanli: imgSrc(p.osmanliMGold), misir: imgSrc(p.misirMGold) };
  }, [props.romaMGold, props.osmanliMGold, props.misirMGold]);
  const backThumbs = useMemo<Record<Series, string | null>>(() => {
    const p = props as unknown as Record<string, IkasImage | null | undefined>;
    return { roma: imgSrc(p.romaMGold), osmanli: imgSrc(p.osmanliFGold) ?? imgSrc(p.osmanliMGold), misir: imgSrc(p.misirFGold) ?? imgSrc(p.misirMGold) };
  }, [props.romaMGold, props.osmanliFGold, props.osmanliMGold, props.misirFGold, props.misirMGold]);

  const faceState = currentFace === "front" ? front : back;
  /* 2. yüz tasarlanmadıysa arka yüzde 1. yüzün serisinin klasik arka yüzü (referans v4 drawReverse). */
  const showReverse = currentFace === "back" && !backEnabled;
  /* 22 mm'de isim ve tarih işlenmez (referans v4 drawCoin is22 dalı). */
  const faceRoman = !is22 && SERIES_RULES[faceState.series].dateOn && faceState.dateOn ? dateToRoman(faceState.date) : "";
  const faceArt = artwork(faceState);
  const reverseSrc = (() => {
    const p = props as unknown as Record<string, IkasImage | null | undefined>;
    for (const k of reverseCandidates(front.series, finish)) if (p[k]) return getDefaultSrc(p[k]!);
    return null;
  })();
  const maskSrc = imgSrc(props.romaMonogramMask);

  /* ------------------------------------------------------------ eylemler */
  const setMaterial = (key: MaterialKey) => {
    setMaterialState(key);
    if (product) {
      selectVariantFor(product, key, variantSize);
      setOptionRealPrices(product);
    }
  };

  /* Boyut (referans v4 setSize): 22 mm'de iki yüzde sarık ve büst kapanır. */
  const setSize = (next: CoinSize) => {
    setSizeState(next);
    if (next === "22") {
      setFront((f) => ({ ...f, sarik: false, bust: false }));
      setBack((b) => ({ ...b, sarik: false, bust: false }));
    }
    if (product && hasSizeVariant) {
      selectVariantFor(product, material, next);
      setOptionRealPrices(product);
    }
  };

  const flipTo = useCallback(
    (target: FaceKey, scroll: boolean) => {
      if (target === currentFace) return;
      setFlipping(true);
      window.setTimeout(() => {
        setCurrentFace(target);
        setFlipping(false);
        if (scroll) {
          const el = target === "front" ? frontStepRef.current : backStepRef.current;
          if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 100, behavior: "smooth" });
        }
      }, FLIP_MS);
    },
    [currentFace],
  );

  /* 2. yüz kapatılınca ön yüze dönülmez: arka yüzdeyken serinin klasik arka yüzü çizilir (referans v4). */
  const setBackEnabled = (on: boolean) => {
    setBackEnabledState(on);
    if (on && currentFace === "front") flipTo("back", false);
  };

  /* Yüzü Çevir 2. yüzü açmaz: tasarlanmadıysa arka yüzde klasik arka yüz görünür (ücretsiz). Çevirince ilgili
     tasarım bölümüne kaydırır (referans v4 flipCoin). */
  const flipCoin = () => {
    flipTo(currentFace === "front" ? "back" : "front", true);
  };

  const clearDesign = () => {
    setFront(defaultFace("roma", "M"));
    setBack(defaultFace("osmanli", "F"));
    setSamePhoto(false);
    setConsentMissing({ front: false, back: false });
    setCurrentFace("front");
  };

  const patchFront = (patch: Partial<FaceState>) => {
    setFront((s) => ({ ...s, ...patch }));
    if (samePhoto && patch.photos) setBack((b) => ({ ...b, photos: patch.photos!.slice() }));
    if (patch.consent !== undefined) setConsentMissing((m) => ({ ...m, front: false }));
  };
  const patchBack = (patch: Partial<FaceState>) => {
    setBack((s) => ({ ...s, ...patch }));
    if (patch.consent !== undefined) setConsentMissing((m) => ({ ...m, back: false }));
  };
  const toggleSamePhoto = (on: boolean) => {
    setSamePhoto(on);
    setBack((b) => ({ ...b, photos: on ? front.photos.slice() : [null, null, null], consent: on ? true : b.consent }));
  };

  const requestPhotoGuide = useCallback(() => {
    if (!pgBody && !photoGuideImage) return Promise.resolve(true);
    return new Promise<boolean>((resolve) => {
      guideResolver.current = resolve;
      setGuideOpen(true);
    });
  }, [pgBody, photoGuideImage]);
  const closeGuide = (ok: boolean) => {
    setGuideOpen(false);
    guideResolver.current?.(ok);
    guideResolver.current = null;
  };

  /* Galeriden gelen seçim: ?seri=&cinsiyet=&materyal= (docs/collection-gallery.md §2.5).
     Ürün yükleme effect'inden SONRA çalışmalı ki URL'deki materyal varyant materyalini ezsin. */
  useEffect(() => {
    let q: Record<string, string> = {};
    try {
      q = Router.router_getQueryParams() ?? {};
    } catch {
      return;
    }
    const d = parseDesignQuery(q);
    if (!d.series && !d.gender && !d.material) return;
    setFront((f) => {
      const series = d.series ?? f.series;
      return { ...f, series, gender: d.gender ?? f.gender, text: f.text.slice(0, SERIES_RULES[series].limit) };
    });
    setCurrentFace("front");
    if (d.material) setMaterial(d.material);
    // Parametreleri temizle: sayfa yenilenince seçim ve kaydırma tekrarlanmasın
    try {
      const url = new URL(window.location.href);
      for (const k of DESIGN_PARAM_KEYS) url.searchParams.delete(k);
      window.history.replaceState(window.history.state, "", url.toString());
    } catch {
      /* URL güncellenemezse sessizce geç */
    }
    // Çapa linki gibi anlık atla; görseller yüklenmeden atlanırsa sonradan kayan düzen hedefi kaçırır.
    let t = 0;
    const jump = () => {
      t = window.setTimeout(() => rootRef.current?.scrollIntoView({ block: "start" }), 50);
    };
    if (document.readyState === "complete") jump();
    else window.addEventListener("load", jump, { once: true });
    return () => {
      window.removeEventListener("load", jump);
      window.clearTimeout(t);
    };
  }, []);

  /* Yüz bölümü görünürken sikkeyi otomatik çevir (viewport %45 çizgisi) */
  useEffect(() => {
    let raf = 0;
    let last: FaceKey | null = null;
    const check = () => {
      raf = 0;
      const f = frontStepRef.current?.getBoundingClientRect();
      const b = backStepRef.current?.getBoundingClientRect();
      if (!f || !b) return;
      const refY = window.innerHeight * 0.45;
      let target: FaceKey;
      if (f.top <= refY && f.bottom >= refY) target = "front";
      else if (b.top <= refY && b.bottom >= refY) target = "back";
      else target = Math.abs((f.top + f.bottom) / 2 - refY) < Math.abs((b.top + b.bottom) / 2 - refY) ? "front" : "back";
      // 2. yüz bölümüne gelince sikke her zaman döner: tasarlanmadıysa klasik arka yüz, açıksa portre (referans v4).
      if (target !== last) {
        last = target;
        if (target !== currentFace) flipTo(target, false);
      }
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [currentFace, flipTo]);

  /* Mobil: sticky önizleme "Keseye At" butonunu örtmesin */
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 860px)");
    let raf = 0;
    const clamp = () => {
      raf = 0;
      const prev = previewRef.current;
      const stop = addBtnRef.current;
      if (!prev) return;
      if (!mq.matches || !stop) {
        prev.style.transform = "";
        return;
      }
      const headerH = parseFloat(getComputedStyle(prev).getPropertyValue("--header-h")) || 84;
      const overlap = headerH + prev.offsetHeight + 104 + 16 - stop.getBoundingClientRect().top;
      prev.style.transform = overlap > 0 ? `translate3d(0, ${-Math.round(overlap)}px, 0)` : "";
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(clamp);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    clamp();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  /* Materyal kapıları (referans v4 applyMaterialGates): hediye notu yalnız 14 ve 22 ayarda (gümüşte gizli,
     zorunluluk da kalkar), stil testi yalnız 14 ayarda. */
  const giftNoteVisible = showGiftNote && material !== "silver";
  const styleTestVisible = material === "14k";

  /* Hediye notu: yalnız sikkedeki serilerin parşömeni seçilebilir (tek yüz 1, çift yüz en çok 2). */
  const giftAllowed: Series[] = backEnabled && back.series !== front.series ? [front.series, back.series] : [front.series];
  const giftAllowedKey = giftAllowed.join(",");

  /* ------------------------------------------------------------ ikas opsiyon senkronu */
  const syncOptions = () => {
    if (!product || !options.length) return;
    const faces: Array<[string, FaceState, boolean]> = [
      [optFace1, front, true],
      [optFace2, back, backEnabled],
    ];
    for (const o of platingOpts) setCheckbox(o, isPlated && o === platingOpt);
    setCheckbox(backOpt, backEnabled);
    /* Zincir seçimi v4'te kaldırıldı (kullanıcı kararı 3). Geçiş güvencesi: admin'deki "Zincir Uzunluğu" henüz
       zorunluysa sepete ekleme reddedilmesin diye 55 cm (eski varsayılan) yazılır; opsiyon silinince ya da isteğe
       bağlı yapılınca boş kalır ve sepet özetindeki zincir parçası kendiliğinden düşer. */
    const chainOpt = findOption(options, OPTION_CONTRACT.chain);
    setChoiceByKeywords(chainOpt, chainOpt && !chainOpt.isOptional ? ["55"] : []);
    setText(findOption(options, optNote), note);
    // Kayıtlı parşömen artık sikkede yoksa ilk izinli seriye düşer (referans orderProps).
    const gn = giftNoteVisible && giftNote ? giftNote : null;
    const gnCiv = gn ? (giftAllowed.includes(gn.civ) ? gn.civ : giftAllowed[0]) : null;
    setText(findOption(options, optGiftNote), gn ? gn.text : "");
    setChoiceByKeywords(
      findOption(options, optParchment),
      !gnCiv ? [] : gnCiv === "roma" ? ["roma"] : gnCiv === "osmanli" ? ["osman"] : ["misir"],
      // UV fosfor seçeneği referans v4'te kaldırıldı; admin'de "Mısır (UV Fosfor)" değeri kalsa da seçilmez.
      gnCiv === "misir" ? ["uv"] : [],
    );
    for (const [prefix, f, active] of faces) {
      const rule = SERIES_RULES[f.series];
      setChoiceByKeywords(findOption(options, prefix, optSeries), active ? [f.series === "roma" ? "roma" : f.series === "osmanli" ? "osman" : "misir"] : []);
      setChoiceByKeywords(findOption(options, prefix, optGender), active ? (f.gender === "M" ? ["bay", "erkek", "male"] : ["bayan", "kadin", "female"]) : [], f.gender === "M" ? ["bayan"] : []);
      setChoiceByKeywords(findOption(options, prefix, optDirection), active ? [f.direction === "left" ? "sola" : "saga"] : []);
      // 22 mm (referans v4): büst her zaman "Büstsüz"; sarık, isim, tarih ve Roma rakamı boş.
      setChoiceByKeywords(findOption(options, prefix, optBust), active && rule.bustOpt ? (f.bust && !is22 ? ["bustlu", "var", "evet"] : ["bustsuz", "yok", "hayir"]) : []);
      setChoiceByKeywords(findOption(options, prefix, optSarik), active && rule.sarikOpt && !is22 ? (f.sarik ? ["sarikli", "tulbent", "var"] : ["acik", "sariksiz", "yok"]) : []);
      setText(findOption(options, prefix, optName), active && f.nameOn && !is22 ? f.text : "");
      const roman = rule.dateOn && f.dateOn && !is22 ? dateToRoman(f.date) : "";
      setText(findOption(options, prefix, optDate), active && rule.dateOn && f.dateOn && !is22 ? f.date : "");
      setText(findOption(options, prefix, optRoman), active ? roman : "");
      setCheckbox(findOption(options, prefix, optConsent), active && f.consent);
    }
  };
  useEffect(() => {
    syncOptions();
  }, [options, front, back, backEnabled, isPlated, note, platingOpt, giftNote, giftAllowedKey, giftNoteVisible, is22]);

  /* ------------------------------------------------------------ özet */
  const genderLabel = (f: FaceState) => (f.gender === "M" ? props.genderMale ?? "♂ Bay" : props.genderFemale ?? "♀ Bayan");
  const seriesLabel = (s: Series) => (s === "roma" ? props.seriesRoma ?? "Roma" : s === "osmanli" ? props.seriesOsmanli ?? "Osmanlı" : props.seriesMisir ?? "Mısır");
  const faceSummary = (f: FaceState) => {
    const rule = SERIES_RULES[f.series];
    const roman = !is22 && rule.dateOn && f.dateOn ? dateToRoman(f.date) : "";
    // Tarihli seride tarih boşken de " · —" yazılır (referans v4 renderSummary).
    return `${seriesLabel(f.series)} · ${genderLabel(f)} · ${(!is22 && f.nameOn && f.text) || "—"}${rule.dateOn ? ` · ${roman || "—"}` : ""}`;
  };
  const materialLabel = `${materialNames[material]}${isPlated ? ` · ${platingTitle}` : ""}`;

  /* ------------------------------------------------------------ sepete ekleme */
  const consentOk = (): boolean => {
    const missingFront = !front.consent;
    const missingBack = backEnabled && !samePhoto && !back.consent;
    if (!missingFront && !missingBack) return true;
    setConsentMissing({ front: missingFront, back: missingBack });
    showToast(consentMissingToast);
    const el = missingFront ? frontStepRef.current : backStepRef.current;
    if (el) window.scrollTo({ top: el.getBoundingClientRect().bottom + window.scrollY - window.innerHeight + 80, behavior: "smooth" });
    return false;
  };

  const giftNoteOk = (): boolean => {
    if (!giftNoteVisible || giftNote) return true;
    setGiftNoteMissing(true);
    showToast(props.gnMissingToast ?? "");
    giftNoteRef.current?.scrollIntoView({ block: "center", behavior: "smooth" });
    return false;
  };

  const addToCart = () => {
    if (!product || adding) return;
    if (!consentOk()) return;
    if (!giftNoteOk()) return;
    if (sealText) setSealOpen(true);
    else void addToCartConfirmed();
  };

  const addToCartConfirmed = async () => {
    if (!product) return;
    setSealOpen(false);
    setAdding(true);
    try {
      syncOptions();
      const faces: Array<[string, FaceState, boolean]> = [
        [optFace1, front, true],
        [optFace2, back, backEnabled],
      ];
      for (const [prefix, f, active] of faces) {
        const opt = findOption(options, prefix, optPhotos);
        const files = f.photos.filter((x): x is File => !!x);
        if (active && isFile(opt) && files.length) {
          const urls = await uploadOptionFiles(opt!, files);
          // Eksik yüklemede fotoğrafsız sipariş oluşmasın.
          if (urls.length < files.length) {
            showToast(photoUploadErrorToast);
            return;
          }
          if (!opt!.values?.length) opt!.values = urls;
        }
      }
      const optionSet = product.productOptionSet;
      if (optionSet && !hasValidProductOptionSetValues(optionSet)) {
        showToast(optionErrorText);
        return;
      }
      const v = getSelectedProductVariant(product);
      const result = await addItemToCart(v, product, 1);
      if (!result.success) {
        showToast(cartErrorText);
        return;
      }
      let doneToast = addedToast;
      if (redeemCode && cartStore.cart) {
        let r = await saveCouponCode(cartStore.cart, redeemCode);
        /* ikas kupon kodlarını küçük harfle saklayabiliyor; büyük harfle reddedilirse küçük harfle yeniden dene. */
        if (!r.success && cartStore.cart) r = await saveCouponCode(cartStore.cart, redeemCode.toLocaleLowerCase("en-US"));
        setRedeemCode(null);
        setRedeemInput("");
        if (r.success) {
          /* Sertifika tüketildi (referans v4): bildirim, kalıcı mesaj, alan kapalı. */
          setRedeemUsed(true);
          setRedeemMsg(redeemUsedText ? { ok: true, text: redeemUsedText } : null);
          doneToast = redeemUsedToast || addedToast;
        } else {
          setRedeemMsg(null);
          doneToast = redeemFailedToast || addedToast;
        }
      }
      if (optionSet) initProductOptionSetValues(optionSet);
      showToast(doneToast);
      window.dispatchEvent(new CustomEvent("ikas:open-cart-sidebar"));
    } catch (err) {
      console.error("[CoinConfigurator] addToCart", err);
      showToast(cartErrorText);
    } finally {
      setAdding(false);
    }
  };

  const addGift = async () => {
    if (!giftProduct || adding) return;
    setAdding(true);
    try {
      selectVariantFor(giftProduct, material, giftVariantSize);
      // Sertifika ürününde 2. Yüz / Kaplama opsiyonu varsa hediye panelindeki seçim yazılır (referans v4 hediye paneli).
      setCheckbox(giftBackOpt, backEnabled);
      for (const o of giftPlatingOpts) setCheckbox(o, isPlated && o === giftPlatingOpt);
      const giftSet = giftProduct.productOptionSet;
      if (giftSet && !hasValidProductOptionSetValues(giftSet)) {
        showToast(optionErrorText);
        return;
      }
      const v = getSelectedProductVariant(giftProduct);
      const result = await addItemToCart(v, giftProduct, 1);
      if (!result.success) {
        showToast(cartErrorText);
        return;
      }
      showToast(giftAddedToast);
      window.dispatchEvent(new CustomEvent("ikas:open-cart-sidebar"));
    } catch (err) {
      console.error("[CoinConfigurator] addGift", err);
      showToast(cartErrorText);
    } finally {
      setAdding(false);
    }
  };

  const submitRedeem = () => {
    if (redeemUsed) return;
    const code = redeemInput.trim().toUpperCase();
    if (GIFT_CODE_RE.test(code)) {
      setRedeemCode(code);
      setRedeemMsg({ ok: true, text: redeemOkText });
    } else {
      setRedeemCode(null);
      setRedeemMsg({ ok: false, text: redeemErrText });
    }
  };

  /* ------------------------------------------------------------ kaplama bakımı balonu (referans v4) */
  /* Kullanıcı kaplamayı işaretleyince balon açılır; işaret kaldırılınca açılmaz, açık balon da kapanmaz. */
  const onPlateChange = (checked: boolean, where: "main" | "gift") => {
    setPlated((p) => ({ ...p, [material]: checked }));
    if (checked) openPlateCallout(where);
  };
  /* Kart <label> değil: içindeki "i" düğmesi etiketin içinde geçersiz olur ve onay kutusunun adına karışır.
     Karta tıklamak kutuyu değiştirir; "i" düğmesi ve kutunun kendisi hariç (kutu kendi onChange'iyle çalışır). */
  const onPlateCardClick = (e: MouseEvent, where: "main" | "gift") => {
    const t = e.target as HTMLElement | null;
    if (!t || t.closest("button, input")) return;
    onPlateChange(!isPlated, where);
  };
  const plateCareNode = (returnFocusRef: { current: HTMLButtonElement | null }) =>
    plateCallout && (
      <InfoCallout
        key={plateCallout.n}
        className="cfg__callout"
        title={plateCareTitle}
        text={plateCareBody}
        closeLabel={calloutCloseLabel}
        ms={11000}
        returnFocusRef={returnFocusRef}
        onDone={closePlateCallout}
      />
    );

  /* ------------------------------------------------------------ render */
  const faceTexts = props;
  const gnTexts: GiftNoteTexts = {
    eyebrow: props.gnEyebrow ?? "Hediye Notu",
    title: props.gnTitle ?? "Parşömeninizi Seçin",
    facesSingle: props.gnFacesSingle ?? "Tek yüz",
    facesDouble: props.gnFacesDouble ?? "Çift yüz",
    ruleOne: props.gnRuleOne ?? "Yalnızca sikkenizdeki {seri} parşömeni seçilebilir.",
    ruleTwo: props.gnRuleTwo ?? "Yalnızca sikkenizdeki {seri} parşömenleri seçilebilir.",
    and: props.gnAnd ?? "ve",
    seriesNames: { roma: seriesLabel("roma"), osmanli: seriesLabel("osmanli"), misir: seriesLabel("misir") },
    subs: {
      roma: props.gnRomaSub ?? "Anıt Yazısı · Capitalis",
      osmanli: props.gnOsmanliSub ?? "Hat Estetiği · El Yazısı",
      misir: props.gnMisirSub ?? "Özgün Hiyeroglif Alfabesi",
    },
    lockedSub: props.gnLockedSub ?? "Sikkenizde bu seri yok",
    placeholder: props.gnPlaceholder ?? "",
    glyphPlaceholder: props.gnGlyphPlaceholder ?? "",
    suggLabel: props.gnSuggLabel ?? "",
    suggestions: {
      roma: [
        { t: props.gnRomaSugg1 ?? "", s: props.gnRomaSugg1Sub ?? "" },
        { t: props.gnRomaSugg2 ?? "", s: props.gnRomaSugg2Sub ?? "" },
        { t: props.gnRomaSugg3 ?? "", s: props.gnRomaSugg3Sub ?? "" },
      ],
      osmanli: [
        { t: props.gnOsmanliSugg1 ?? "", s: props.gnOsmanliSugg1Sub ?? "" },
        { t: props.gnOsmanliSugg2 ?? "", s: props.gnOsmanliSugg2Sub ?? "" },
        { t: props.gnOsmanliSugg3 ?? "", s: props.gnOsmanliSugg3Sub ?? "" },
      ],
      misir: [
        { t: props.gnMisirSugg1 ?? "", s: props.gnMisirSugg1Sub ?? "" },
        { t: props.gnMisirSugg2 ?? "", s: props.gnMisirSugg2Sub ?? "" },
        { t: props.gnMisirSugg3 ?? "", s: props.gnMisirSugg3Sub ?? "" },
      ],
    },
    inputLabel: props.gnInputLabel ?? "Notunuz",
    inputPlaceholder: props.gnInputPlaceholder ?? "",
    saveText: props.gnSaveText ?? "Notu Kaydet",
    savedText: props.gnSavedText ?? "✓ Not kaydedildi · {seri} parşömeni",
    savedToast: props.gnSavedToast ?? "",
    cardText: props.gnCardText ?? "",
    openText: props.gnOpenText ?? "Parşömen Seç",
    editText: props.gnEditText ?? "Düzenle",
    removeText: props.gnRemoveText ?? "Kaldır",
    closeLabel,
  };
  const gnPapers = { roma: imgSrc(gnPaperRoma), osmanli: imgSrc(gnPaperOsmanli), misir: imgSrc(gnPaperMisir) };
  // Glif maskesi 6×6 sprite. Vitrin görsel sunucusu en çok `image_1080` veriyor; daha büyük genişlik
  // (ör. 1440) 404 döner ve hem sikkedeki hiyeroglifler hem parşömendeki maske boş kalır. Canvas hücreyi
  // naturalWidth'ten, CSS maskesi yüzdeden hesapladığı için 1080 (1080×585) yeterli.
  const gnGlyphSrc = gnGlyphMask ? getSrc(gnGlyphMask, 1080) : null;
  const glyphSrc = imgSrc(glyphGuideImage);
  const isGift = giftMode === "gift";
  /* Kaplama kartı DOM'dan kalkınca (22K seçimi, hediye panelinin kapanması) balon da biter; yoksa kart geri
     gelince balon kendiliğinden yeniden açılır (referansta balon bir kez yaşar). */
  const mainPlateShown = platingAllowed(material);
  const giftPlateShown = isGift && mainPlateShown && !!giftPlatingOpt;
  useEffect(() => {
    if (plateCallout?.where === "main" && !mainPlateShown) setPlateCallout(null);
    else if (plateCallout?.where === "gift" && !giftPlateShown) setPlateCallout(null);
  }, [plateCallout, mainPlateShown, giftPlateShown]);
  const shownTotal = isGift && giftProduct ? giftTotalText : totalText;
  /* Fiyat değişince "price pop" (referans v4 renderPriceAndBadge(true)); ilk gösterimde oynamaz.
     Anahtar değişince öğe yeniden kurulur, animasyon baştan başlar. */
  const [pricePop, setPricePop] = useState(0);
  const lastShownTotal = useRef<string | null>(null);
  useEffect(() => {
    const prev = lastShownTotal.current;
    lastShownTotal.current = shownTotal;
    if (prev != null && shownTotal != null && prev !== shownTotal) setPricePop((n) => n + 1);
  }, [shownTotal]);
  /* Hediye panelindeki 2. yüz farkı sertifika ürününün opsiyonundan. */
  const giftBackPriceText = giftBackOpt && giftBase != null ? formatCurrency(optionExtraPrice(giftBackOpt, giftCurrency, giftBase), giftCurrency, giftSymbol) : null;
  const styleTest = [
    { src: imgSrc(styleTestImage1), alt: styleTestAlt1 },
    { src: imgSrc(styleTestImage2), alt: styleTestAlt2 },
    { src: imgSrc(styleTestImage3), alt: styleTestAlt3 },
  ]
    .map((s, i) => ({ ...s, i }))
    .filter((s): s is { src: string; alt: string; i: number } => !!s.src);
  const activeStyle = styleTest.some((s) => s.i === styleOpt) ? styleOpt : styleTest[0]?.i;

  /* Boyut seçimi (referans v4): 1. adımda ve "Miras Hediye Et" panelinde aynı kartlar, ortak seçim. */
  const sizePicker = (where: "main" | "gift") =>
    sizeChoices.length > 0 && (
      <div className={cx("cfg__size", where === "gift" && "cfg__size--gift")}>
        <div className="cfg__size-label" id={`mon-size-label-${where}`}>{sizeLabel}</div>
        <div className="cfg__size-grid" role="group" aria-labelledby={`mon-size-label-${where}`}>
          {sizeChoices.map((sz) => (
            <button key={sz} type="button" className={cx("cfg__size-card", size === sz && "is-active")} aria-pressed={size === sz} onClick={() => setSize(sz)}>
              <span className={`cfg__size-disc cfg__size-disc--${sz}`} aria-hidden="true" />
              <span className="cfg__size-mm">{sz === "22" ? size22Title : sz === "26" ? size26Title : size32Title}</span>
              <span className="cfg__size-sub">{sz === "22" ? size22Sub : sz === "26" ? size26Sub : size32Sub}</span>
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <section
      ref={rootRef}
      id={anchorId || undefined}
      className={cx("cfg", theme.className, isGift && "is-gift")}
      style={{ ...theme.style, ...(!theme.isNight ? dayTextVars() : {}), ...(!theme.isNight && backgroundColor ? { backgroundColor } : {}) }}
    >
      <div className="cfg__head">
        {eyebrow && <div className="mon-eyebrow cfg__eyebrow">{eyebrow}</div>}
        {/* Ürün sayfasında konfigüratör sayfanın ana içeriği; orada başlık h1 olur (Hero yok). */}
        <Title className="cfg__title">
          {title} {titleAccent && <em>{titleAccent}</em>}
        </Title>
        {(description || descriptionMobile) && (
          <p className="cfg__desc">
            {/* Mobilde önizleme üstte, adımlar altta: ayrı metin (referans v2) */}
            <span className={cx(descriptionMobile && "cfg__desc-wide")}>{description}</span>
            {descriptionMobile && <span className="cfg__desc-narrow">{descriptionMobile}</span>}
          </p>
        )}
      </div>

      <div className="cfg__shell">
        {/* ---------------- Sol: sticky önizleme ---------------- */}
        <div className="cfg__preview" ref={previewRef}>
          <div className="cfg__face-label">
            <span className="cfg__dot" aria-hidden="true" />
            <span>{currentFace === "front" ? faceFrontLabel : faceBackLabel}</span>
          </div>
          <div className={cx("cfg__stage", size !== "32" && `is-${size}`)}>
            {/* Önizlemede gerçek oran (referans v4): 22 mm %68,75, 26 mm %81,25 */}
            <div className="cfg__stage-coin">
              <CoinCanvas
                src={showReverse ? reverseSrc : faceArt.src}
                variant={showReverse ? "reverse" : "portrait"}
                series={showReverse ? front.series : faceState.series}
                finish={finish}
                look22k={look22k}
                direction={faceState.direction}
                readyLeft={faceArt.readyLeft}
                text={!showReverse && !is22 && faceState.nameOn ? faceState.text : ""}
                roman={showReverse ? "" : faceRoman}
                maskSrc={maskSrc}
                glyphSheetSrc={gnGlyphSrc}
                flipping={flipping}
                ariaLabel={currentFace === "front" ? faceFrontLabel : faceBackLabel}
              />
            </div>
            {previewNote && <span className="cfg__preview-note">{previewNote}</span>}
          </div>
          <div className="cfg__preview-actions">
            {/* ≤480px: sikke (240px) yan sütunlara yer bırakmıyor. Etiketler görsel olarak
                gizlenir (erişilebilir ad olarak kalır), düğmeler ikona iner. */}
            <button type="button" className="cfg__flip" onClick={flipCoin}>
              <FlipIcon className="cfg__flip-icon" />
              <span className="cfg__btn-label">{flipLabel}</span>
            </button>
            <button type="button" className="cfg__clear" onClick={clearDesign}>
              <TrashIcon className="cfg__clear-icon" />
              <span className="cfg__btn-label">{clearLabel}</span>
            </button>
          </div>
          <div className="cfg__price-box">
            <div className={cx("cfg__price-label", redeemCode && "is-redeemed")}>{redeemCode ? redeemAppliedLabel : priceLabel}</div>
            <div key={pricePop} className={cx("mon-price cfg__price", pricePop > 0 && "mon-anim-price-pop")}>{shownTotal ?? "—"}</div>
            <div className="cfg__price-sub">{shownTotal ? priceSub : priceUnavailableText}</div>
          </div>
        </div>

        {/* ---------------- Sağ: adımlar ---------------- */}
        <div className="cfg__form">
          {/* Adım 1 */}
          <section className="cfg__step">
            {sizePicker("main")}
            <h3 className="cfg__step-title">{step1Title} <em>{step1TitleAccent}</em></h3>
            {step1Hint && <p className="cfg__hint">{step1Hint}</p>}
            <div className="cfg__materials">
              {materialCards.map((m) => (
                <button key={m.key} type="button" className={cx("mon-card cfg__mat", material === m.key && "is-active")} aria-pressed={material === m.key} onClick={() => setMaterial(m.key)}>
                  <span className={`cfg__swatch cfg__swatch--${m.key}`} aria-hidden="true" />
                  <span className="cfg__mat-name">{m.name}</span>
                  <span className="cfg__mat-price">{m.price ?? ""}</span>
                  <span className="cfg__mat-spec">{m.spec}</span>
                </button>
              ))}
            </div>
            {chainNote && <p className="cfg__mat-note">{chainNote}</p>}
            {!product && materialMissingText && <p className="cfg__notice">{materialMissingText}</p>}
            {platingAllowed(material) && (
              <>
                <div className={cx("cfg__plate", isPlated && "is-active")} onClick={(e) => onPlateCardClick(e, "main")}>
                  <input type="checkbox" checked={isPlated} aria-label={platingTitle} onChange={(e) => onPlateChange((e.target as HTMLInputElement).checked, "main")} />
                  <span className="cfg__plate-box" aria-hidden="true" />
                  <span className="cfg__plate-body">
                    <span className="cfg__plate-name">
                      {platingTitle}{" "}
                      <button ref={plateInfoRef} type="button" className="cfg__info-dot cfg__info-dot--sm" aria-label={platingInfoAria} onClick={() => openPlateCallout("main")}>
                        i
                      </button>
                    </span>
                    <span className="cfg__plate-desc">{material === "14k" ? platingDesc14k : platingDescSilver}</span>
                  </span>
                  {platingLabel && <span className={cx("cfg__plate-price", platingLabel === platingFreeText && "is-free")}>{platingLabel}</span>}
                </div>
                {plateCallout?.where === "main" && plateCareNode(plateInfoRef)}
              </>
            )}
          </section>

          {/* Adım 2 — 1. Yüz */}
          <section className="cfg__step" ref={frontStepRef}>
            <h3 className="cfg__step-title">{step2Title} <em>{step2TitleAccent}</em></h3>
            {step2Hint && <p className="cfg__hint">{step2Hint}</p>}
            <FaceDesigner
              face="front"
              state={front}
              onChange={patchFront}
              thumbs={thumbs}
              glyphGuideSrc={glyphSrc}
              texts={faceTexts}
              onActivate={() => flipTo("front", false)}
              requestPhotoGuide={requestPhotoGuide}
              onToast={showToast}
              onOpenDirectionInfo={openDirInfo}
              photoTooLargeToast={photoTooLargeToast}
              photoTypeToast={photoTypeToast}
              consentMissing={consentMissing.front}
              size22={is22}
            />
          </section>

          <div className="mon-divider cfg__divider">{faceDividerText}</div>

          {/* Adım 3 — 2. Yüz */}
          <section className="cfg__step" ref={backStepRef}>
            <h3 className="cfg__step-title">{step3Title} <em>{step3TitleAccent}</em></h3>
            {step3Hint && <p className="cfg__hint">{step3Hint}</p>}
            <label className={cx("cfg__back-toggle", backEnabled && "is-active")}>
              <input type="checkbox" checked={backEnabled} onChange={(e) => setBackEnabled((e.target as HTMLInputElement).checked)} />
              <span className="cfg__back-box" aria-hidden="true" />
              <span className="cfg__back-text">
                {backToggleText} {backPriceText && <b>(+{backPriceText})</b>}
              </span>
            </label>
            {backToggleDesc && <p className="cfg__back-desc">{backToggleDesc}</p>}
            <FaceDesigner
              face="back"
              state={back}
              onChange={patchBack}
              thumbs={backThumbs}
              glyphGuideSrc={glyphSrc}
              texts={faceTexts}
              onActivate={() => backEnabled && flipTo("back", false)}
              requestPhotoGuide={requestPhotoGuide}
              onToast={showToast}
              onOpenDirectionInfo={openDirInfo}
              photoTooLargeToast={photoTooLargeToast}
              photoTypeToast={photoTypeToast}
              samePhoto={{ on: samePhoto, onToggle: toggleSamePhoto }}
              consentMissing={consentMissing.back}
              disabled={!backEnabled}
              size22={is22}
            />
          </section>

          {giftNoteVisible && (
            <div ref={giftNoteRef}>
            <GiftNote
              allowed={giftAllowed}
              doubleFace={backEnabled}
              papers={gnPapers}
              glyphMask={gnGlyphSrc}
              texts={gnTexts}
              saved={giftNote}
              missing={giftNoteMissing}
              onSave={saveGiftNote}
              onToast={showToast}
            />
            </div>
          )}

          {/* Sipariş notu */}
          <div className="cfg__note">
            <label className="cfg__note-label" htmlFor="mon-order-note">
              {noteLabel} {noteOptional && <span>{noteOptional}</span>}
            </label>
            <textarea id="mon-order-note" className="mon-field cfg__note-input" rows={3} maxLength={400} placeholder={notePlaceholder} value={note} onInput={(e) => setNote((e.target as HTMLTextAreaElement).value)} />
            <span className="cfg__note-count">{note.length} / 400</span>
          </div>

          {/* Adım 4 — Özet */}
          <section className="cfg__step">
            <h3 className="cfg__step-title">{step4Title} <em>{step4TitleAccent}</em></h3>
            {step4Hint && <p className="cfg__hint">{step4Hint}</p>}

            {styleTestVisible && styleTest.length > 0 && (
              <div className="cfg__style-test">
                {styleTestLabel && <p className="cfg__style-label">{styleTestLabel}</p>}
                <div className="cfg__style-grid">
                  {styleTest.map((s) => (
                    <button key={s.i} type="button" className={cx("cfg__style-opt", activeStyle === s.i && "is-active")} aria-pressed={activeStyle === s.i} onClick={() => setStyleOpt(s.i)}>
                      <img src={s.src} alt={s.alt} loading="lazy" />
                      <span className="cfg__style-check" aria-hidden="true">✓</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="cfg__summary">
              <div className="cfg__row">
                <span className="cfg__k">{sumMaterial}</span>
                <span className="cfg__v">
                  {materialLabel}
                  {(materialSpecs[material] || diameterText) && (
                    <span className="cfg__v-note">
                      {" · "}
                      {[materialSpecs[material], diameterText].filter(Boolean).join(" · ")}
                      {specNote ? ` ${specNote}` : ""}
                    </span>
                  )}
                </span>
              </div>
              {!isGift && (
                <div className="cfg__row">
                  <span className="cfg__k">{sumFront}</span>
                  <span className="cfg__v">{faceSummary(front)}</span>
                </div>
              )}
              {!isGift && backEnabled && (
                <div className="cfg__row">
                  <span className="cfg__k">{sumBack}</span>
                  <span className="cfg__v">{faceSummary(back)}</span>
                </div>
              )}
              <div className="cfg__row cfg__row--total">
                <span className="cfg__k">{sumTotal}</span>
                <span className="cfg__v cfg__total">{shownTotal ?? "—"}</span>
              </div>
            </div>

            {showGiftMode && (
              <div className="cfg__gift">
                {/* Teslim Al paneli açıkken de "Kendim İçin" seçili kalır (referans v4). Teslim Al sekme değil, aç/kapa düğmesi
                    (aria-expanded); böylece aynı anda yalnız bir sekme seçili duyurulur. */}
                <button type="button" className={cx("cfg__gift-self", giftMode !== "gift" && "is-active")} role="tab" aria-selected={giftMode !== "gift"} onClick={() => setGiftMode("self")}>
                  <span aria-hidden="true">✦</span> {giftSelfText}
                </button>
                <div className="cfg__gift-tabs" role="tablist">
                  <button type="button" className={cx("cfg__gift-tab", giftMode === "gift" && "is-active")} role="tab" aria-selected={giftMode === "gift"} onClick={() => setGiftMode("gift")}>
                    <span aria-hidden="true">❦</span> {giftGiftText}
                  </button>
                  <button type="button" className={cx("cfg__gift-tab", giftMode === "redeem" && "is-active")} aria-expanded={giftMode === "redeem"} onClick={() => setGiftMode((m) => (m === "redeem" ? "self" : "redeem"))}>
                    <span aria-hidden="true">✦</span> {giftRedeemText}
                  </button>
                </div>

                {giftMode === "redeem" && (
                  <div className="cfg__redeem mon-anim-reveal">
                    {redeemIntro && <p className="cfg__redeem-intro">{redeemIntro}</p>}
                    <div className="cfg__redeem-row">
                      <input type="text" className="mon-field cfg__redeem-input" placeholder={redeemPlaceholder} maxLength={40} value={redeemInput} disabled={redeemUsed} onInput={(e) => setRedeemInput((e.target as HTMLInputElement).value)} />
                      <button type="button" className="mon-btn mon-btn--gold" disabled={redeemUsed} onClick={submitRedeem}>{redeemButton}</button>
                    </div>
                    {redeemMsg && <p className={cx("cfg__redeem-msg", redeemMsg.ok ? "is-ok" : "is-err")}>{redeemMsg.text}</p>}
                  </div>
                )}

                {isGift && (
                  <div className="cfg__gift-panel mon-anim-fade-up">
                    {giftIntro && <p className="cfg__gift-intro">{giftIntro}</p>}
                    {sizePicker("gift")}
                    {giftChooseLabel && <div className="mon-label cfg__gift-label">{giftChooseLabel}</div>}
                    {/* 2. yüz anahtarı (referans v4): ana adımdaki seçimle ortak; sertifika ürününde "2. Yüz" opsiyonu varsa gösterilir. */}
                    {giftBackOpt && (
                      <>
                        <label className={cx("cfg__back-toggle cfg__back-toggle--gift", backEnabled && "is-active")}>
                          <input type="checkbox" checked={backEnabled} onChange={(e) => setBackEnabled((e.target as HTMLInputElement).checked)} />
                          <span className="cfg__back-box" aria-hidden="true" />
                          <span className="cfg__back-text">
                            {backToggleText} {giftBackPriceText && <b>(+{giftBackPriceText})</b>}
                          </span>
                        </label>
                        {backToggleDesc && <p className="cfg__back-desc">{backToggleDesc}</p>}
                      </>
                    )}
                    <div className="cfg__gift-cards">
                      {giftCards.map((m) => (
                        <button key={m.key} type="button" className={cx("mon-card cfg__gift-card", material === m.key && "is-active")} aria-pressed={material === m.key} onClick={() => setMaterial(m.key)}>
                          <span className={`cfg__swatch cfg__swatch--${m.key} cfg__swatch--sm`} aria-hidden="true" />
                          <span className="cfg__gift-name">{m.name}</span>
                          <span className="cfg__gift-price">{m.price ?? ""}</span>
                        </button>
                      ))}
                    </div>
                    {/* Kaplama kartı (referans v4): sertifika ürününde "Kaplama" opsiyonu varsa; ana adımdaki seçimle ortak. */}
                    {platingAllowed(material) && giftPlatingOpt && (
                      <>
                        <div className={cx("cfg__plate", isPlated && "is-active")} onClick={(e) => onPlateCardClick(e, "gift")}>
                          <input type="checkbox" checked={isPlated} aria-label={platingTitle} onChange={(e) => onPlateChange((e.target as HTMLInputElement).checked, "gift")} />
                          <span className="cfg__plate-box" aria-hidden="true" />
                          <span className="cfg__plate-body">
                            <span className="cfg__plate-name">
                              {platingTitle}{" "}
                              <button ref={giftPlateInfoRef} type="button" className="cfg__info-dot cfg__info-dot--sm" aria-label={platingInfoAria} onClick={() => openPlateCallout("gift")}>
                                i
                              </button>
                            </span>
                            <span className="cfg__plate-desc">{material === "14k" ? platingDesc14k : platingDescSilver}</span>
                          </span>
                          {giftPlatingLabel && <span className={cx("cfg__plate-price", giftPlatingLabel === platingFreeText && "is-free")}>{giftPlatingLabel}</span>}
                        </div>
                        {plateCallout?.where === "gift" && plateCareNode(giftPlateInfoRef)}
                      </>
                    )}
                    {!giftProduct && giftMissingText && <p className="cfg__notice">{giftMissingText}</p>}
                  </div>
                )}
              </div>
            )}

            {isGift ? (
              <button ref={addBtnRef} type="button" className="mon-btn mon-btn--brushed cfg__add" disabled={!giftProduct || adding} onClick={() => void addGift()}>
                {adding ? addingText : giftAddText}
              </button>
            ) : (
              <button ref={addBtnRef} type="button" className="mon-btn mon-btn--brushed cfg__add" disabled={!product || adding} onClick={addToCart}>
                {adding ? addingText : addToCartText}
              </button>
            )}
            {!product && productMissingText && <p className="cfg__notice cfg__notice--center">{productMissingText}</p>}

            {/* Baştaki simge altın (referans v4 .trust b); iade satırı tam genişlikte, ortalı, iki satır. */}
            <div className="cfg__trust">
              {[trust1, trust2, trust3].filter(Boolean).map((t, i) => (
                <span key={i}>{trustParts(t)}</span>
              ))}
              {(trust4 || trust4Line2) && (
                <span className="cfg__trust-return">
                  {trustParts(trust4)}
                  {trust4 && trust4Line2 && <br />}
                  {trust4Line2}
                </span>
              )}
            </div>
          </section>
        </div>
      </div>

      <SealModal open={sealOpen} title={sealTitle} html={sealText} cancelText={sealCancel} confirmText={sealConfirm} onCancel={() => setSealOpen(false)} onConfirm={() => void addToCartConfirmed()} />
      <DirectionInfoModal
        open={dirInfoOpen}
        title={dirModalTitle}
        lead={dirModalLead}
        kicker={dirModalKicker}
        subtitle={dirModalSub}
        clauses={[
          { title: dirClause1Title, text: dirClause1Text },
          { title: dirClause2Title, text: dirClause2Text },
          { title: dirClause3Title, text: dirClause3Text },
          { title: dirClause4Title, text: dirClause4Text },
        ]}
        closeLabel={dirModalCloseLabel}
        onClose={closeDirInfo}
        returnFocusTo={dirInfoOpener.current}
      />
      <PhotoGuideModal
        open={guideOpen}
        title={pgTitle}
        intro={pgIntro}
        imageSrc={imgSrc(photoGuideImage)}
        imageAlt={pgImageAlt || pgCaption || pgTitle}
        caption={pgCaption}
        bodyHtml={pgBody}
        cancelText={pgCancel}
        confirmText={pgConfirm}
        closeLabel={closeLabel}
        onCancel={() => closeGuide(false)}
        onConfirm={() => closeGuide(true)}
      />
      <div className={cx("cfg__toast", toastShow && "is-show")} role="status" aria-live="polite">
        {toast && <span key={toastN}>{toast}</span>}
      </div>
    </section>
  );
}

export default CoinConfigurator;
