import { useEffect, useState } from "preact/hooks";
import { getDefaultSrc, createMediaSrcset, type IkasImage, type IkasNavigationLink } from "@ikas/bp-storefront";
import { observer } from "@ikas/component-utils";
import { linkAttrs } from "../../utils/links";

interface Props {
  active: boolean;
  previewKey: string;
  night: boolean;
  coinImage?: IkasImage | null;
  eyebrow: string;
  title: string;
  text: string;
  contactLabel: string;
  contactLinks: IkasNavigationLink[];
  previewBadge: string;
}

const STORE_KEY = "monart_preview";
const QUERY_KEY = "onizleme";

/**
 * Bu kural sayfadaki her şeyi gizler, yalnız perde görünür kalır. Bileşen CSS'i derlemede scope'landığı için
 * ham <style> kullanılıyor. Sunucu render'ında da geldiği için ziyaretçi asıl siteyi bir an bile görmez.
 * visibility gizlenen öğeleri hem tıklamadan hem klavye odağından çıkarır; başka section'ların z-index'i önemsizleşir.
 */
const LOCK_CSS =
  "html,body{overflow:hidden!important}" +
  "body *{visibility:hidden!important}" +
  "[data-mon-gate],[data-mon-gate] *{visibility:visible!important}";

/** Gizli önizleme: ?onizleme=<kod> tarayıcıya yazılır, ?onizleme=<başka bir şey> siler. */
function readBypass(key: string): boolean {
  if (!key) return false;
  let fromQuery: string | null = null;
  try {
    fromQuery = new URLSearchParams(window.location.search).get(QUERY_KEY);
  } catch {
    /* yok say */
  }
  try {
    if (fromQuery !== null) {
      if (fromQuery === key) localStorage.setItem(STORE_KEY, key);
      else localStorage.removeItem(STORE_KEY);
    }
    if (localStorage.getItem(STORE_KEY) === key) return true;
  } catch {
    /* depolama kapalıysa yalnız bu sayfa görünümü için URL'ye bak */
  }
  return fromQuery === key;
}

const ComingSoonGate = observer(function ComingSoonGate({
  active,
  previewKey,
  night,
  coinImage,
  eyebrow,
  title,
  text,
  contactLabel,
  contactLinks,
  previewBadge,
}: Props) {
  // İlk render (sunucu ve hydrate) perdeyi gösterir; önizleme izni tarayıcıda, efektte okunur.
  const [bypassed, setBypassed] = useState(false);

  useEffect(() => {
    setBypassed(active ? readBypass(previewKey.trim()) : false);
  }, [active, previewKey]);

  if (!active) return null;

  if (bypassed) {
    return previewBadge ? (
      <p className="gate-badge" role="status">
        <span className="gate-badge__dot" aria-hidden="true" />
        {previewBadge}
      </p>
    ) : null;
  }

  const coinSrc = coinImage ? getDefaultSrc(coinImage) : "";
  const links = contactLinks.filter((l) => l?.href);

  return (
    <div className="gate" data-mon-gate="">
      <style dangerouslySetInnerHTML={{ __html: LOCK_CSS }} />
      {night && <div className="mon-grain gate__grain" aria-hidden="true" />}
      <main className="gate__inner">
        {coinSrc && (
          <div className="gate__coin" aria-hidden="true">
            <img
              className="gate__coin-img"
              src={coinSrc}
              srcSet={createMediaSrcset(coinImage!)}
              sizes="168px"
              alt=""
            />
          </div>
        )}
        {eyebrow && <span className="mon-eyebrow mon-glow-text gate__eyebrow">{eyebrow}</span>}
        {title && <h1 className="gate__title">{title}</h1>}
        <span className="gate__rule" aria-hidden="true" />
        {text && <p className="gate__text">{text}</p>}
        {(contactLabel || links.length > 0) && (
          <div className="gate__contact">
            {contactLabel && <span className="gate__contact-label">{contactLabel}</span>}
            {links.length > 0 && (
              <ul className="gate__links">
                {links.map((link, i) => (
                  <li key={i}>
                    <a className="gate__link" {...linkAttrs(link)}>
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </main>
    </div>
  );
});

export default ComingSoonGate;
