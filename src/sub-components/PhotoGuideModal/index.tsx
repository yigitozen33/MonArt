import { useEffect } from "preact/hooks";
import { useScrollLock } from "../../utils/theme-mode";
import { CloseIcon } from "../Icons";

interface Props {
  open: boolean;
  title: string;
  intro: string;
  imageSrc: string | null;
  imageAlt: string;
  caption: string;
  /** RICH_TEXT (HTML): h4/p blokları */
  bodyHtml: string;
  cancelText: string;
  confirmText: string;
  closeLabel: string;
  onCancel: () => void;
  onConfirm: () => void;
}

/** RICH_TEXT gövdesini başlık (h4) gruplarına böler: her grup bir madde (referans v4 .pg-guide__item). */
function guideItems(html: string): string[] {
  return (html ?? "")
    .split(/(?=<h4[\s>])/i)
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Portre çekim açıları rehberi — fotoğraf seçmeden önce açılır. */
export default function PhotoGuideModal({ open, title, intro, imageSrc, imageAlt, caption, bodyHtml, cancelText, confirmText, closeLabel, onCancel, onConfirm }: Props) {
  useScrollLock(open);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onCancel]);

  return (
    <div className={`pguide${open ? " is-open" : ""}`} aria-hidden={!open}>
      <div className="pguide__backdrop mon-backdrop" onClick={onCancel} />
      <div className="pguide__panel mon-panel mon-scrollbar" role="dialog" aria-modal="true" aria-labelledby="mon-pguide-title">
        <button type="button" className="mon-btn mon-btn--icon mon-btn--close pguide__close" aria-label={closeLabel} onClick={onCancel}>
          <CloseIcon className="mon-icon" />
        </button>
        <header className="pguide__head">
          <h3 id="mon-pguide-title" className="pguide__title mon-gold-text">{title}</h3>
          {intro && <p className="pguide__intro">{intro}</p>}
        </header>
        {imageSrc && (
          <figure className="pguide__figure">
            <img src={imageSrc} alt={imageAlt} loading="lazy" />
            {caption && <figcaption>{caption}</figcaption>}
          </figure>
        )}
        {/* Tek sütun düz liste; açı maddelerinden (ilk üç) sonraki kural maddeleri üst çizgili (referans v4 .pg-guide__item--rules). */}
        <div className="pguide__body">
          {guideItems(bodyHtml).map((item, i) => (
            <div key={i} className={`pguide__item${i >= 3 ? " pguide__item--rules" : ""}`} dangerouslySetInnerHTML={{ __html: item }} />
          ))}
        </div>
        <div className="pguide__actions">
          <button type="button" className="mon-btn mon-btn--outline" onClick={onCancel}>
            {cancelText}
          </button>
          <button type="button" className="mon-btn mon-btn--gold" onClick={onConfirm}>
            {confirmText}
          </button>
        </div>
      </div>
    </div>
  );
}
