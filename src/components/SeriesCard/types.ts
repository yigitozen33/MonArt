// This file is auto-generated — do not edit manually.
import type { IkasImage, IkasNavigationLink } from "@ikas/bp-storefront";
import type { Seri } from "../../global-types";

export interface Props {
  badge?: string;
  name?: string;
  subtitle?: string;
  description?: string;
  frontImage?: IkasImage | null;
  frontAlt?: string;
  /** Roma kartında boş bırakılırsa konfigüratörün varsayılan Bayan yüzü (Roma · Bayan · Altın · Büstsüz) mühürlü basılır; buraya görsel seçilirse o kullanılır. Osmanlı/Mısır kartında boşsa kart dönmez. */
  backImage?: IkasImage | null;
  backAlt?: string;
  link?: IkasNavigationLink | null;
  flipLabel?: string;
  /** Doluysa karta tıklayınca linke ?seri=<seri> eklenir */
  seriesKey?: Seri;
  flipAriaLabel?: string;
  /** Roma kartında boş bırakılırsa koddaki MA mührü kullanılır; buraya görsel seçilirse o basılır. Osmanlı/Mısır kartında doldurmayın. Konfigüratörün 'Roma · MA Darphane Mührü' görseliyle aynı dosya. */
  stampMask?: IkasImage | null;
}
