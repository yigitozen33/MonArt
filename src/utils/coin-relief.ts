import type { Direction } from "./coin";

/**
 * Sikke canvas'ı için ortak kabartma ve görsel yükleme yardımcıları. Konfigüratör önizlemesi (`CoinCanvas`)
 * ve Hero seri kartı (`SeriesCard`) aynı MA mührünü buradan çizer.
 */

const imgCache = new Map<string, HTMLImageElement>();

export function loadImage(src: string): Promise<HTMLImageElement> {
  const cached = imgCache.get(src);
  if (cached && cached.complete && cached.naturalWidth > 0) return Promise.resolve(cached);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("coin image failed: " + src));
    img.src = src;
    imgCache.set(src, img);
  });
}

export async function tryLoad(src: string | null | undefined): Promise<HTMLImageElement | null> {
  if (!src) return null;
  try {
    return await loadImage(src);
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ kabartma (MA mührü, hiyeroglif) */

/** Ortak offscreen katmanlar: şekil (layer), boyalı kopya (tmp), sikkenin metalinden gövde (body). */
let reliefCanvases: { layer: HTMLCanvasElement; tmp: HTMLCanvasElement; body: HTMLCanvasElement } | null = null;

export function reliefLayers(w: number, h: number) {
  if (!reliefCanvases) {
    reliefCanvases = { layer: document.createElement("canvas"), tmp: document.createElement("canvas"), body: document.createElement("canvas") };
  }
  for (const c of Object.values(reliefCanvases)) {
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }
  const L = reliefCanvases.layer.getContext("2d")!;
  L.setTransform(1, 0, 0, 1, 0, 0);
  L.clearRect(0, 0, w, h);
  return reliefCanvases;
}

export interface ReliefStyle {
  /** Gövde: sikkenin kendi pikselleri bu filtreyle, şekle maskelenir */
  bodyFilter: string;
  /** u = R / 276 birimiyle katmanlar */
  shadow: { color: string; alpha: number; blur: number; dx: number; dy: number };
  shadow2: { alpha: number; dx: number; dy: number };
  light: { alpha: number; dx: number; dy: number };
  /** Gövdenin üstüne screen ile ikinci kat (hiyeroglif) */
  shine?: number;
  /** Dış hale (hiyeroglif) */
  halo?: { color: string; alpha: number; blur: number };
}

/** `layer`'daki şekli ana canvas'a kabartma olarak basar (referans v4 drawRomaMA / _drawMisirGlyphs). */
export function stampRelief(ctx: CanvasRenderingContext2D, layers: NonNullable<typeof reliefCanvases>, u: number, st: ReliefStyle) {
  const { layer, tmp, body } = layers;
  const w = ctx.canvas.width;
  const h = ctx.canvas.height;
  const T = tmp.getContext("2d")!;
  const tint = (col: string) => {
    T.setTransform(1, 0, 0, 1, 0, 0);
    T.globalCompositeOperation = "source-over";
    T.clearRect(0, 0, w, h);
    T.drawImage(layer, 0, 0);
    T.globalCompositeOperation = "source-in";
    T.fillStyle = col;
    T.fillRect(0, 0, w, h);
    T.globalCompositeOperation = "source-over";
  };
  // gövde, gölge/ışık çizilmeden önce sikkenin temiz metalinden alınır (altın/gümüş/22K tonuna kendiliğinden uyar)
  const B = body.getContext("2d")!;
  B.setTransform(1, 0, 0, 1, 0, 0);
  B.globalCompositeOperation = "source-over";
  B.clearRect(0, 0, w, h);
  B.filter = st.bodyFilter;
  B.drawImage(ctx.canvas, 0, 0);
  B.filter = "none";
  B.globalCompositeOperation = "destination-in";
  B.drawImage(layer, 0, 0);
  B.globalCompositeOperation = "source-over";

  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  // 1) gölge (ışık sol üstten)
  tint(st.shadow.color);
  ctx.globalAlpha = st.shadow.alpha;
  ctx.filter = `blur(${(st.shadow.blur * u).toFixed(2)}px)`;
  ctx.drawImage(tmp, st.shadow.dx * u, st.shadow.dy * u);
  ctx.filter = "none";
  ctx.globalAlpha = st.shadow2.alpha;
  ctx.drawImage(tmp, st.shadow2.dx * u, st.shadow2.dy * u);
  // 2) parlak üst kenar
  tint("rgb(255,246,214)");
  ctx.globalAlpha = st.light.alpha;
  ctx.drawImage(tmp, st.light.dx * u, st.light.dy * u);
  // 3) gövde
  ctx.globalAlpha = 1;
  ctx.drawImage(body, 0, 0);
  // 4) ışıltı
  if (st.shine) {
    ctx.globalCompositeOperation = "screen";
    ctx.globalAlpha = st.shine;
    ctx.drawImage(body, 0, 0);
    ctx.globalCompositeOperation = "source-over";
  }
  // 5) dış hale
  if (st.halo) {
    tint(st.halo.color);
    ctx.globalAlpha = st.halo.alpha;
    ctx.filter = `blur(${(st.halo.blur * u).toFixed(2)}px)`;
    ctx.globalCompositeOperation = "screen";
    ctx.drawImage(tmp, 0, 0);
    ctx.filter = "none";
    ctx.globalCompositeOperation = "source-over";
  }
  ctx.restore();
}

/**
 * Roma — ense arkasında kabartma "MA" darphane mührü (referans v4 drawRomaMA). Sağa bakan portrede saat 9,
 * sola bakanda saat 3; boncuk halkasının dibine dayalı, M'nin uçları dış çembere bakar. Harfler aynalanmaz.
 * `cx` sikkenin merkezi (kare canvas), `r` sikke görselinin yarıçapı (canvas pikseli).
 */
export function drawRomaMA(ctx: CanvasRenderingContext2D, mask: HTMLImageElement, direction: Direction, cx: number, r: number) {
  try {
    const layers = reliefLayers(ctx.canvas.width, ctx.canvas.height);
    const th = direction === "left" ? 0 : Math.PI;
    const h = r * 0.15;
    const w = (h * mask.naturalWidth) / mask.naturalHeight;
    const rad = r * (0.875 - 0.15 / 2);
    const L = layers.layer.getContext("2d")!;
    L.translate(cx + Math.cos(th) * rad, cx + Math.sin(th) * rad);
    L.rotate(th + Math.PI / 2);
    L.drawImage(mask, -w / 2, -h / 2, w, h);
    L.setTransform(1, 0, 0, 1, 0, 0);
    stampRelief(ctx, layers, r / 276, {
      bodyFilter: "brightness(1.22) contrast(1.08)",
      shadow: { color: "rgb(40,22,4)", alpha: 0.85, blur: 0.9, dx: 1.3, dy: 1.7 },
      shadow2: { alpha: 0.6, dx: 0.7, dy: 0.9 },
      light: { alpha: 0.7, dx: -0.6, dy: -0.8 },
    });
  } catch (e) {
    console.warn("[coin-relief] MA mührü", e);
  }
}
