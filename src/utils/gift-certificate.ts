import type { IkasNavigationLink, IkasProduct } from "@ikas/bp-storefront";

/**
 * "Miras Hediye Sertifikası" satış anahtarı (Yiğit, 21.12.2026: "aktifliğini kapatalım").
 *
 * false: sertifika sitede görünmez ve sepete eklenemez. Footer ve LegalPage menüsündeki
 * "Hediye Sertifikası" linkleri gizlenir, sertifika ürününün sayfasında konfigüratör çizilmez ve
 * sepete ekleme reddedilir, sepetteki kupon etiketi "sertifika" demez, konfigüratörün güven satırındaki
 * 3. rozet ("✦ Sertifika", `trust3`) gizlenir.
 * true: hepsi eskisi gibi döner. Kod, editör prop'ları ve değerleri silinmedi.
 *
 * Tek anahtar: aynı ayar Footer, LegalPage, CartPage ve CoinConfigurator'da (birden çok sayfada)
 * tekrar edileceği için editör prop'u yerine sabit. Açmak için true yapıp build + yayın.
 */
export const GIFT_CERTIFICATE_ON_SALE = false;

/** Sertifika şartları sayfasının yolu (ikas sayfası "Hediye Sertifikası Şartları"). */
const TERMS_PATH = "/pages/hediye-sertifikasi";
/** Sertifika ürününün slug'ı; editörde `giftProduct` bağlı değilse yedek eşleşme. */
const PRODUCT_SLUG = "miras-hediye-sertifikasi";

function pathOf(href: string): string {
  try {
    return decodeURI(new URL(href, "http://x").pathname).replace(/\/+$/, "");
  } catch {
    return href;
  }
}

/** Link sertifika şartları sayfasına mı gidiyor (dil öneki dahil: /en/pages/hediye-sertifikasi). */
export function isGiftCertificateLink(link: IkasNavigationLink | null | undefined): boolean {
  return !!link?.href && pathOf(link.href).endsWith(TERMS_PATH);
}

/** Satış kapalıyken sertifika linklerini listeden çıkarır; açıkken listeye dokunmaz. */
export function withoutGiftCertificateLinks<T extends IkasNavigationLink>(links: T[]): T[] {
  return GIFT_CERTIFICATE_ON_SALE ? links : links.filter((l) => !isGiftCertificateLink(l));
}

/**
 * Satış kapalıyken bu ürün sertifika mı. `giftProduct` editördeki "Hediye Sertifikası Ürünü" bağlaması;
 * bağlı değilse slug'a bakılır.
 */
export function isBlockedGiftCertificate(
  product: IkasProduct | null | undefined,
  giftProduct: IkasProduct | null | undefined,
): boolean {
  if (GIFT_CERTIFICATE_ON_SALE || !product) return false;
  return (!!giftProduct?.id && product.id === giftProduct.id) || product.metaData?.slug === PRODUCT_SLUG;
}
