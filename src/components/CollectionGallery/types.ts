// This file is auto-generated — do not edit manually.
import type { IkasNavigationLink, IkasImage, IkasNumberRange } from "@ikas/bp-storefront";

export interface Props {
  backLink?: IkasNavigationLink | null;
  title?: string;
  inviteText?: string;
  discoverText?: string;
  /** 'Bu Modeli Tasarla' ve 'Seriyi Keşfet' buraya ?seri=&cinsiyet=&materyal= ekleyerek gider */
  designLink?: IkasNavigationLink | null;
  colMale?: string;
  colFemale?: string;
  colModel?: string;
  colPackaging?: string;
  rowSilver?: string;
  row14k?: string;
  row22k?: string;
  /** Lightbox alt satırında */
  genderMale?: string;
  /** Lightbox alt satırında */
  genderFemale?: string;
  /** Görseli olmayan hücrelerde yer tutucu göster */
  showEmptyCells?: boolean;
  lbCta?: string;
  lbHint?: string;
  lbPrev?: string;
  lbNext?: string;
  lbClose?: string;
  lbZoom?: string;
  lbOpen?: string;
  /** Boş bırakılırsa seri gizlenir */
  romaTab?: string;
  romaEyebrow?: string;
  romaTitle?: string;
  romaTitleItalic?: string;
  romaBody1?: string;
  romaBody2?: string;
  romaTag1?: string;
  romaTag2?: string;
  romaTag3?: string;
  romaSilverMale?: IkasImage | null;
  romaSilverFemale?: IkasImage | null;
  romaSilverModel?: IkasImage | null;
  romaSilverPackaging?: IkasImage | null;
  romaGold14Male?: IkasImage | null;
  romaGold14Female?: IkasImage | null;
  romaGold14Model?: IkasImage | null;
  romaGold14Packaging?: IkasImage | null;
  romaGold22Male?: IkasImage | null;
  romaGold22Female?: IkasImage | null;
  romaGold22Model?: IkasImage | null;
  romaGold22Packaging?: IkasImage | null;
  /** Boş bırakılırsa seri gizlenir */
  osmanliTab?: string;
  osmanliEyebrow?: string;
  osmanliTitle?: string;
  osmanliTitleItalic?: string;
  osmanliBody1?: string;
  osmanliBody2?: string;
  osmanliTag1?: string;
  osmanliTag2?: string;
  osmanliTag3?: string;
  osmanliSilverMale?: IkasImage | null;
  osmanliSilverFemale?: IkasImage | null;
  osmanliSilverModel?: IkasImage | null;
  osmanliSilverPackaging?: IkasImage | null;
  osmanliGold14Male?: IkasImage | null;
  osmanliGold14Female?: IkasImage | null;
  osmanliGold14Model?: IkasImage | null;
  osmanliGold14Packaging?: IkasImage | null;
  osmanliGold22Male?: IkasImage | null;
  osmanliGold22Female?: IkasImage | null;
  osmanliGold22Model?: IkasImage | null;
  osmanliGold22Packaging?: IkasImage | null;
  /** Boş bırakılırsa seri gizlenir */
  misirTab?: string;
  misirEyebrow?: string;
  misirTitle?: string;
  misirTitleItalic?: string;
  misirBody1?: string;
  misirBody2?: string;
  misirTag1?: string;
  misirTag2?: string;
  misirTag3?: string;
  misirSilverMale?: IkasImage | null;
  misirSilverFemale?: IkasImage | null;
  misirSilverModel?: IkasImage | null;
  misirSilverPackaging?: IkasImage | null;
  misirGold14Male?: IkasImage | null;
  misirGold14Female?: IkasImage | null;
  misirGold14Model?: IkasImage | null;
  misirGold14Packaging?: IkasImage | null;
  misirGold22Male?: IkasImage | null;
  misirGold22Female?: IkasImage | null;
  misirGold22Model?: IkasImage | null;
  misirGold22Packaging?: IkasImage | null;
  anchorId?: string;
  backgroundColor?: string;
  /** Kapalıyken 14 ve 22 ayar kartlarında 'Çok Yakında' etiketi görünür; büyütme penceresinde 'Bu Modeli Tasarla' yerine aynı etiket çıkar. Açınca altın kartlar eskisi gibi tasarıma yönlendirir. */
  goldOnSale?: boolean;
  /** Altın satışı kapalıyken 14 ve 22 ayar görselli kartlarda rozet ve büyütme penceresinde etiket. Boş bırakılırsa ikisi de gösterilmez. */
  goldSoonLabel?: string;
  /** Görselli kartın üstüne gelince alt kısımda ad ve materyalin arkasındaki katman. 0: katman ve yazı gösterilmez. */
  overlayStrength?: IkasNumberRange;
}
