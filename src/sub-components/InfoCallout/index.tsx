import { useEffect, useRef, useState } from "preact/hooks";
import type { RefObject } from "preact";
import { observer } from "@ikas/component-utils";
import { cx } from "../../utils/theme-mode";

interface Props {
  title: string;
  text: string;
  /** "×" düğmesinin erişilebilir adı */
  closeLabel: string;
  /** Balonun açık kalma süresi (ms); referans v4: kaplama 11000, portre yönü 10000, varsayılan 9000 */
  ms?: number;
  /** İsteğe bağlı bağlantı düğmesi (ör. "Tarihçeyi oku →"); tıklanınca balon kapanır, sonra `onMore` çalışır */
  moreLabel?: string;
  onMore?: () => void;
  /** Kapanış animasyonu bitince çağrılır; parent balonu DOM'dan kaldırır */
  onDone: () => void;
  /** Balon kapanırken odak içindeyse odağın döneceği öğe (genelde balonu açan "i" düğmesi) */
  returnFocusRef?: RefObject<HTMLElement>;
  className?: string;
}

/** Kapanış geçişi (CSS .32s) bitene kadar beklenen süre; referans v4: 380 ms */
const OUT_MS = 380;
/** Duraklatmadan sonra en az bu kadar daha açık kalır (referans v4) */
const MIN_RESUME_MS = 1200;

/**
 * Kendiliğinden kapanan bilgi balonu (referans v4 `.info-callout`, monart-lux.js setupInfoCallouts).
 * Akış içinde durur (alttaki içeriği iter), süre dolunca ilerleme çubuğuyla kapanır.
 * Fare üstündeyken ve klavye odağı balonun içindeyken sayaç durur (odak duraklatması referansta yok; erişilebilirlik eki).
 * Aynı balonu baştan başlatmak için parent `key`'i değiştirir.
 */
export const InfoCallout = observer(function InfoCallout({ title, text, closeLabel, ms = 9000, moreLabel, onMore, onDone, returnFocusRef, className }: Props) {
  const [phase, setPhase] = useState<"enter" | "in" | "out">("enter");
  const [paused, setPaused] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const left = useRef(ms);
  const startedAt = useRef(0);
  const hovered = useRef(false);
  const focused = useRef(false);
  const closing = useRef(false);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const dismiss = () => {
    if (closing.current) return;
    closing.current = true;
    window.clearTimeout(timer.current);
    // Odak balonun içindeyse (× ya da bağlantı), balon silinmeden açan düğmeye geri ver.
    const root = rootRef.current;
    if (root && typeof document !== "undefined" && root.contains(document.activeElement)) {
      returnFocusRef?.current?.focus({ preventScroll: true });
    }
    setPhase("out");
    timer.current = window.setTimeout(() => doneRef.current(), OUT_MS);
  };
  const dismissRef = useRef(dismiss);
  dismissRef.current = dismiss;

  const run = (d: number) => {
    window.clearTimeout(timer.current);
    left.current = d;
    startedAt.current = Date.now();
    timer.current = window.setTimeout(() => dismissRef.current(), d);
  };

  const pause = () => {
    if (closing.current) return;
    window.clearTimeout(timer.current);
    left.current -= Date.now() - startedAt.current;
    setPaused(true);
  };
  const resume = () => {
    if (closing.current || hovered.current || focused.current) return;
    setPaused(false);
    run(Math.max(MIN_RESUME_MS, left.current));
  };

  useEffect(() => {
    const raf = requestAnimationFrame(() => setPhase((p) => (p === "enter" ? "in" : p)));
    run(ms);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer.current);
    };
  }, []);

  const onEnter = () => {
    if (!hovered.current && !focused.current) pause();
    hovered.current = true;
  };
  const onLeave = () => {
    hovered.current = false;
    resume();
  };
  const onFocusIn = () => {
    if (!hovered.current && !focused.current) pause();
    focused.current = true;
  };
  const onFocusOut = (e: FocusEvent) => {
    const next = e.relatedTarget as Node | null;
    if (next && rootRef.current?.contains(next)) return;
    focused.current = false;
    resume();
  };

  return (
    <div
      ref={rootRef}
      className={cx("icall", phase === "in" && "is-in", phase === "out" && "is-out", paused && "is-paused", className)}
      role="status"
      style={{ "--ms": `${ms}ms` }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      onFocusCapture={onFocusIn}
      onBlurCapture={onFocusOut}
    >
      <span className="icall__mark" aria-hidden="true">i</span>
      <div className="icall__body">
        {title && <div className="icall__title">{title}</div>}
        {text && <p className="icall__text">{text}</p>}
        {moreLabel && onMore && (
          <button
            type="button"
            className="mon-btn mon-btn--quiet icall__more"
            onClick={() => {
              dismiss();
              onMore();
            }}
          >
            {moreLabel}
          </button>
        )}
      </div>
      <button type="button" className="icall__x" aria-label={closeLabel} onClick={dismiss}>
        ×
      </button>
      <span className="icall__bar" aria-hidden="true" />
    </div>
  );
});

export default InfoCallout;
