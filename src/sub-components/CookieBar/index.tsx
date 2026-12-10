import { useEffect, useState } from "preact/hooks";
import {
  customerStore,
  getCustomerConsentGranted,
  handleCustomerConsentGrant,
  type IkasNavigationLink,
} from "@ikas/bp-storefront";
import { observer } from "@ikas/component-utils";
import { linkAttrs } from "../../utils/links";

interface Props {
  active: boolean;
  /** Yakında ekranının önizleme rozeti sol altta durduğunda kart onun üstüne çıkar. */
  raised?: boolean;
  eyebrow: string;
  text: string;
  link?: IkasNavigationLink | null;
  acceptText: string;
  declineText: string;
}

/** Ret ikas'ta kaydedilmiyor (API yalnız onay tutar); tercihi burada saklıyoruz. */
const DECLINE_KEY = "monart_cookie_declined";
/** Mağaza deposu açılışta onayı localStorage'dan okur; kart ondan sonra ve sakin bir gecikmeyle gelir. */
const SHOW_DELAY_MS = 900;
const LEAVE_MS = 320;

function readDeclined(): boolean {
  try {
    return localStorage.getItem(DECLINE_KEY) === "1";
  } catch {
    return false;
  }
}

const CookieBar = observer(function CookieBar({
  active,
  raised,
  eyebrow,
  text,
  link,
  acceptText,
  declineText,
}: Props) {
  // Sunucu ve hydrate render'ı boş; tercih tarayıcıda, efektte okunur.
  const [ready, setReady] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [closed, setClosed] = useState(false);

  useEffect(() => {
    if (!active) return;
    setDeclined(readDeclined());
    const t = setTimeout(() => setReady(true), SHOW_DELAY_MS);
    return () => clearTimeout(t);
  }, [active]);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setClosed(true), LEAVE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  const granted = getCustomerConsentGranted(customerStore);
  if (!active || !ready || closed || declined || granted) return null;

  const accept = () => {
    handleCustomerConsentGrant(customerStore);
    setLeaving(true);
  };
  const decline = () => {
    try {
      localStorage.setItem(DECLINE_KEY, "1");
    } catch {
      /* depolama kapalıysa yalnız bu sayfa görünümünde gizlenir */
    }
    setLeaving(true);
  };

  const hasLink = !!(link?.href && link.label);
  const className = ["ckb", raised ? "ckb--raised" : "", leaving ? "is-leaving" : ""].filter(Boolean).join(" ");

  return (
    <div className={className} role="region" aria-label={eyebrow || undefined}>
      <div className="ckb__head">
        <span className="ckb__seal" aria-hidden="true">
          <span className="ckb__seal-star">✦</span>
        </span>
        {eyebrow && <p className="mon-eyebrow ckb__eyebrow">{eyebrow}</p>}
      </div>
      {text && <p className="ckb__text">{text}</p>}
      {hasLink && (
        <a className="ckb__link" {...linkAttrs(link)}>
          {link!.label}
          <span className="ckb__link-arrow" aria-hidden="true">›</span>
        </a>
      )}
      <div className="ckb__actions">
        <button type="button" className="mon-btn mon-btn--outline ckb__btn" onClick={decline} disabled={leaving}>
          {declineText}
        </button>
        <button type="button" className="mon-btn mon-btn--gold ckb__btn" onClick={accept} disabled={leaving}>
          {acceptText}
        </button>
      </div>
    </div>
  );
});

export default CookieBar;
