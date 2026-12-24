import { getThemeSetting, hasProductVariantStock, IkasProductVariant } from "@ikas/bp-storefront";

/**
 * Altın (14 / 22 ayar) satışının tek anahtarı: editör › Tema Ayarları › "Altın Satışta (14 / 22 Ayar)"
 * (BOOLEAN global değişken). Ana sayfadaki sikke tasarlayıcı ve koleksiyon galerisi bunu okur.
 * Anahtar literal kalmalı: tema başka mağazaya taşınırken yalnız kodda açıkça yazılan anahtarlar taşınır.
 * Değişken yoksa ya da okunamıyorsa altın kapalı sayılır.
 */
export function isGoldOnSale(): boolean {
  try {
    return getThemeSetting("_oh0kcsLLqR")?.value === true;
  } catch {
    return false;
  }
}

/** Varyant satılabilir mi: var, admin'de aktif ve stokta (ya da stoksuz satışa açık). */
export function variantSellable(v: IkasProductVariant | null | undefined): v is IkasProductVariant {
  return !!v && v.isActive !== false && hasProductVariantStock(v);
}
