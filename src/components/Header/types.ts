// This file is auto-generated — do not edit manually.
import type { IkasImage, IkasNavigationLinkList, IkasNavigationLink } from "@ikas/bp-storefront";

export interface Props {
  /** Yuvarlak MA monogram sikke */
  logoCoin?: IkasImage | null;
  /** MonetArts logotype */
  logoWordmark?: IkasImage | null;
  logoAlt?: string;
  logoHeight?: number;
  navLinks?: IkasNavigationLinkList;
  showCta?: boolean;
  ctaLink?: IkasNavigationLink | null;
  showThemeToggle?: boolean;
  showLanguageSwitcher?: boolean;
  showAccount?: boolean;
  showCart?: boolean;
  sticky?: boolean;
  menuLabel?: string;
  closeLabel?: string;
  themeToggleLabel?: string;
  languageLabel?: string;
  accountLabel?: string;
  cartLabel?: string;
  cartTitle?: string;
  cartEmptyText?: string;
  cartEmptyHint?: string;
  cartEmptyButtonText?: string;
  totalLabel?: string;
  checkoutButtonText?: string;
  viewCartButtonText?: string;
  removeLabel?: string;
  quantityLabel?: string;
  backgroundColor?: string;
  blurBackground?: boolean;
  cartFrontLabel?: string;
  cartBackLabel?: string;
  /** Kaplama opsiyonu işaretliyse satır başlığına eklenir */
  cartPlatingLabel?: string;
  decreaseLabel?: string;
  increaseLabel?: string;
  /** Koyu zeminli sikke görselini daireyi dolduracak kadar büyütür */
  logoCoinScale?: number;
  checkoutIcon?: IkasImage | null;
  cartCouponPlaceholder?: string;
  cartCouponApplyText?: string;
  cartCouponApplyingText?: string;
  cartCouponRemoveText?: string;
  cartCouponEmptyText?: string;
  cartCouponErrorText?: string;
  cartCouponFreeText?: string;
  cartSubtotalLabel?: string;
  cartDiscountLabel?: string;
  /** Sayfa zemininde referanstaki ince grain katmanı (gece overlay, gündüz çok hafif) */
  showGrain?: boolean;
  /** 22 mm satırının meta metni: Ø 22 mm · Tek yüz */
  cartSingleFaceText?: string;
  /** 22 mm satırının meta metni: Ø 22 mm · Çift yüz */
  cartDoubleFaceText?: string;
  /** Açıkken her sayfada yalnız 'şu an kapalıyız' ekranı görünür. Açılış günü kapatın. */
  gateActive?: boolean;
  /** Site kapalıyken ?onizleme=<kod> ile giren tarayıcı gerçek siteyi görür. ?onizleme=kapat ile geri alınır. Boşsa önizleme kapalı. */
  gatePreviewKey?: string;
  /** Şeffaf zeminli MA monogram halkası önerilir */
  gateCoinImage?: IkasImage | null;
  gateEyebrow?: string;
  gateTitle?: string;
  gateText?: string;
  gateContactLabel?: string;
  gateContactLinks?: IkasNavigationLinkList;
  /** Gizli önizleme koduyla girene sol altta gösterilir */
  gatePreviewBadge?: string;
  /** Kabul eden ya da reddeden ziyaretçiye bir daha gösterilmez */
  cookieActive?: boolean;
  cookieEyebrow?: string;
  cookieText?: string;
  /** Bağlantının metni açıklamanın altında gösterilir */
  cookieLink?: IkasNavigationLink | null;
  cookieAcceptText?: string;
  cookieDeclineText?: string;
  /** Kapalıyken 14 ve 22 ayar altın seçenekleri sitede 'Yakında' görünür, seçilemez ve sepete eklenemez; yalnız 925 gümüş satılır. Açınca altın satışı geri gelir. */
  goldOnSale?: boolean;
}
