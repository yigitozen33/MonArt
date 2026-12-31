import { getThemeSetting, hasProductVariantStock, IkasProduct, IkasProductVariant } from "@ikas/bp-storefront";
import { MaterialKey, materialFromLabel } from "./coin";

/**
 * Altın (14 / 22 ayar) "Çok Yakında" anahtarı: editör › Tema Ayarları'ndaki BOOLEAN global değişken (Yiğit, 28.12.2026).
 * Açıkken ana sayfadaki sikke tasarlayıcı, üründe aktif varyantı olmayan altın materyalini "Çok Yakında" kartı olarak
 * çizer; koleksiyon galerisi altın büyütmesinde tasarla linki vermez. Satışı bu anahtar AÇMAZ: altın yalnız ikas
 * admin'de varyantı aktifken satılır (bkz. materialOnSale). Anahtar literal kalmalı: tema başka mağazaya taşınırken
 * yalnız kodda açıkça yazılan anahtarlar taşınır. Değişken yoksa ya da okunamıyorsa kapalı sayılır (kart çizilmez).
 */
export function showGoldSoon(): boolean {
  try {
    return getThemeSetting("_oh0kcsLLqR")?.value === true;
  } catch {
    return false;
  }
}

/**
 * Materyal satışta mı: gümüş her zaman; 14 / 22 ayar yalnız üründe o materyalin aktif bir varyantı varsa. ikas pasif
 * varyantı vitrine göndermez, ürün yokken de altın satılmaz; böylece varyant verisi olmadan altın hiçbir yoldan sepete
 * giremez. Belge gelince admin'de altın varyantları aktif yapmak yeterli.
 */
export function materialOnSale(product: IkasProduct | null | undefined, m: MaterialKey): boolean {
  if (m === "silver") return true;
  return !!product?.variants?.some((v) => v.isActive !== false && v.variantValues?.some((vv) => materialFromLabel(vv.name) === m));
}

/** Varyant satılabilir mi: var, admin'de aktif ve stokta (ya da stoksuz satışa açık). */
export function variantSellable(v: IkasProductVariant | null | undefined): v is IkasProductVariant {
  return !!v && v.isActive !== false && hasProductVariantStock(v);
}
