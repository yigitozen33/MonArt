/**
 * Altın satışı anahtarı (Yiğit, 21.12.2026: altın "Yakında", yalnız gümüş satışta).
 *
 * Tek anahtar Header'daki "Altın Satışta" ayarıdır (Satış grubu, varsayılan kapalı). Header her sayfada olduğu
 * için değeri tarayıcıda `window`'a yazar ve olayla duyurur; konfigüratör ve galeri `useGoldOnSale()` ile okur.
 * Anahtar okunamazsa (Header yok, sunucu render'ı) altın kapalı sayılır: güvenli taraf gümüştür.
 * Altın kodu yerinde durur; anahtar açılınca 14 ve 22 ayar eskisi gibi seçilir.
 */
import { useEffect, useState } from "preact/hooks";
import type { MaterialKey } from "./coin";

const EVENT_NAME = "monart:gold-sale";

declare global {
  interface Window {
    __monGoldOnSale?: boolean;
  }
}

export function publishGoldOnSale(on: boolean): void {
  if (typeof window === "undefined") return;
  window.__monGoldOnSale = on;
  window.dispatchEvent(new CustomEvent<boolean>(EVENT_NAME, { detail: on }));
}

/** SSR'da ve ilk render'da false (altın kapalı); mount sonrası Header'ın değerine geçer ve değişiklikleri dinler. */
export function useGoldOnSale(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    setOn(window.__monGoldOnSale === true);
    const onChange = (e: Event) => setOn((e as CustomEvent<boolean>).detail === true);
    window.addEventListener(EVENT_NAME, onChange);
    return () => window.removeEventListener(EVENT_NAME, onChange);
  }, []);
  return on;
}

/** Materyal şu an satılabilir mi: gümüş her zaman, 14 / 22 ayar yalnız altın satıştayken. */
export function materialOnSale(key: MaterialKey, goldOnSale: boolean): boolean {
  return key === "silver" || goldOnSale;
}
