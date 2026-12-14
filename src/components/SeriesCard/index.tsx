import { useEffect, useRef, useState } from "preact/hooks";
import { getDefaultSrc, createMediaSrcset, IkasImage } from "@ikas/bp-storefront";
import { Props } from "./types";
import { useSectionTheme, cx } from "../../utils/theme-mode";
import { linkAttrs, withQuery } from "../../utils/links";
import { FlipIcon } from "../../sub-components/Icons";
import { drawRomaMA, tryLoad } from "../../utils/coin-relief";
import { ROMA_MA_MASK } from "../../utils/roma-ma-mask";

const AUTO_FLIP_MS = 4000;

/** Canvas çözünürlüğü: 200px kartın ~2,4 katı (retina). */
const STAMP_CANVAS = 480;

/**
 * Roma kartının arka yüzü boşsa konfigüratörün varsayılan Bayan yüzü (romaFGoldNobust; `defaultFace` büstsüz).
 * Aynı tema görseli dev ve müşteri mağazasında aynı id ile durur, editörde elle adım gerekmez.
 */
const ROMA_WOMAN_FACE: IkasImage = {
  id: "theme-images/5f71ee8d-310f-4de6-bdcd-11269276cf14",
  isVideo: false,
};

/**
 * Görselin üstüne, konfigüratör önizlemesindeki kabartma MA mührünü basar (aynı `drawRomaMA`).
 * Sikke canvas'a görselle birebir aynı yere çizilir; çizilene kadar şeffaftır, alttaki <img> görünür kalır.
 */
function StampLayer({ src, maskSrc }: { src: string; maskSrc: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    let cancelled = false;
    void Promise.all([tryLoad(src), tryLoad(maskSrc)]).then(([img, mask]) => {
      const ctx = ref.current?.getContext("2d");
      if (cancelled || !ctx || !img || !mask) return;
      const k = Math.min(STAMP_CANVAS / img.naturalWidth, STAMP_CANVAS / img.naturalHeight);
      const w = img.naturalWidth * k;
      const h = img.naturalHeight * k;
      ctx.clearRect(0, 0, STAMP_CANVAS, STAMP_CANVAS);
      ctx.drawImage(img, (STAMP_CANVAS - w) / 2, (STAMP_CANVAS - h) / 2, w, h);
      // Kart görselleri sağa bakan portre: mühür ensenin arkasında, saat 9'da.
      drawRomaMA(ctx, mask, "right", STAMP_CANVAS / 2, Math.min(w, h) / 2);
    });
    return () => {
      cancelled = true;
    };
  }, [src, maskSrc]);
  return <canvas ref={ref} width={STAMP_CANVAS} height={STAMP_CANVAS} className="series-card__stamp" aria-hidden="true" />;
}

function CoinFace({ image, alt, side, maskSrc }: { image?: IkasImage | null; alt: string; side: "front" | "back"; maskSrc: string | null }) {
  return (
    <div className={`series-card__face series-card__face--${side}`}>
      {image ? (
        <img src={getDefaultSrc(image)} srcSet={createMediaSrcset(image)} sizes="240px" alt={alt} loading="lazy" decoding="async" draggable={false} />
      ) : (
        <span className="series-card__placeholder" aria-hidden="true" />
      )}
      {image && maskSrc && <StampLayer src={getDefaultSrc(image)} maskSrc={maskSrc} />}
    </div>
  );
}

export function SeriesCard(props: Props) {
  const {
    badge = "Nº 01",
    name = "Roma",
    subtitle = "İmparator Serisi",
    description = "",
    frontImage,
    frontAlt = "",
    backImage,
    backAlt = "",
    link,
    flipLabel = "Çevir",
    flipAriaLabel = "Sikkeyi çevir",
    seriesKey,
    stampMask,
  } = props;

  // Child bileşenin wrapper'ı token'ları gündüz değerine sıfırlar; gece paletini kökte yeniden bağla.
  const theme = useSectionTheme();
  const [flipped, setFlipped] = useState(false);
  const back = backImage?.id ? backImage : seriesKey === "roma" ? ROMA_WOMAN_FACE : null;
  const canFlip = !!back;
  // Roma kartı editörde maske seçilmese de konfigüratördeki gibi mühürlü görünür; seçilen görsel önceliklidir.
  const maskSrc = stampMask ? getDefaultSrc(stampMask) : seriesKey === "roma" ? ROMA_MA_MASK : null;
  // Referans gibi sikke 4 sn'de bir kendiliğinden döner; elle çevirince sayaç sıfırlanır.
  const [flipTick, setFlipTick] = useState(0);
  useEffect(() => {
    if (!canFlip || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setFlipped((v) => !v), AUTO_FLIP_MS);
    return () => window.clearInterval(timer);
  }, [canFlip, flipTick]);
  // Seri seçiliyse link galeride o sekmeyi açar (?seri=roma).
  const attrs = linkAttrs(link);
  if (attrs.href && seriesKey) attrs.href = withQuery(attrs.href, { seri: seriesKey });

  return (
    <article className={cx("series-card", flipped && "is-flipped", theme.className)} style={theme.style}>
      {badge && <span className="series-card__badge">{badge}</span>}

      <div className="series-card__coin mon-anim-float">
        <div className="series-card__coin3d">
          <CoinFace image={frontImage} alt={frontAlt || name} side="front" maskSrc={maskSrc} />
          <CoinFace image={back ?? frontImage} alt={backAlt || name} side="back" maskSrc={maskSrc} />
        </div>
      </div>

      {canFlip && (
        <button
          type="button"
          className={cx("series-card__flip", flipped && "is-active")}
          aria-pressed={flipped}
          aria-label={flipAriaLabel || undefined}
          onClick={() => {
            setFlipped((v) => !v);
            setFlipTick((n) => n + 1);
          }}
        >
          <FlipIcon className="series-card__flip-icon" />
          <span>{flipLabel}</span>
        </button>
      )}

      <h3 className="series-card__name">
        {link?.href ? (
          <a className="series-card__link" {...attrs}>
            {name}
          </a>
        ) : (
          name
        )}
      </h3>
      {subtitle && <div className="series-card__sub">{subtitle}</div>}
      {description && <p className="series-card__desc">{description}</p>}
    </article>
  );
}

export default SeriesCard;
