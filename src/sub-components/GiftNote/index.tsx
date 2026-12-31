import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";
import type { ComponentChildren } from "preact";
import { observer } from "@ikas/component-utils";
import type { Series } from "../../utils/coin";
import { cx, useScrollLock } from "../../utils/theme-mode";
import { ensureEmbeddedFont, ensureGoogleFont } from "../../utils/fonts";
import { CAPITALIS_FONT_FAMILY, CAPITALIS_OASIS_TTF_BASE64 } from "../../utils/capitalis-font";
import { GLYPH_CELL_W, GLYPH_ORDER, GLYPH_W, glyphKey } from "../../utils/hieroglyphs";
import { parchmentText } from "../../utils/parchment-text";

/** Kayıtlı notun kartta gösterilen kısa alıntısı. */
const EXCERPT_LEN = 60;

/** Kaydedilen hediye notu; sepete eklerken opsiyonlara yazılır. */
export interface GiftNoteValue {
  civ: Series;
  text: string;
}

export interface GiftNoteTexts {
  eyebrow: string;
  title: string;
  facesSingle: string;
  facesDouble: string;
  ruleOne: string;
  ruleTwo: string;
  and: string;
  seriesNames: Record<Series, string>;
  subs: Record<Series, string>;
  lockedSub: string;
  placeholder: string;
  glyphPlaceholder: string;
  suggLabel: string;
  suggestions: Record<Series, Array<{ t: string; s: string }>>;
  inputLabel: string;
  inputPlaceholder: string;
  saveText: string;
  savedText: string;
  savedToast: string;
  cardText: string;
  openText: string;
  editText: string;
  removeText: string;
  closeLabel: string;
}

interface Props {
  /** Sikkede seçili seriler (1. yüz, açıksa 2. yüz); yalnız bunların parşömeni seçilebilir. */
  allowed: Series[];
  doubleFace: boolean;
  papers: Record<Series, string | null>;
  glyphMask: string | null;
  texts: GiftNoteTexts;
  saved: GiftNoteValue | null;
  /** Sepete eklerken kayıtlı not yoksa kart vurgulanır (hediye notu zorunlu). */
  missing: boolean;
  onSave: (value: GiftNoteValue | null) => void;
  onToast: (msg: string) => void;
}

const ORDER: Series[] = ["roma", "osmanli", "misir"];
/** Parşömen notunun en çok karakter sayısı (marka kararı 10.12.2026: 40). */
const MAX_LEN = 40;
/** Bu sayıdan kısa Mısır notları ikişerli satırlar halinde yukarıdan aşağı dizilir. */
const STACK_MAX = 13;

/** Kağıt görsellerinin oranı ve yazının sığacağı güvenli alan (% iç pay: üst sağ alt sol). */
const PAPER: Record<Series, { ar: string; safe: [number, number, number, number] }> = {
  roma: { ar: "1018 / 1396", safe: [9, 11, 9, 11] },
  osmanli: { ar: "1052 / 1400", safe: [13, 15, 13, 15] },
  misir: { ar: "1059 / 1378", safe: [10, 12, 10, 12] },
};

/* Mısır glif haritası (GLYPH_W, GLYPH_ORDER, glyphKey) sikke canvas'ıyla ortak: utils/hieroglyphs.ts */

/** Tek glif: maske kağıtta `--glyph`, hücre konumu `--bx` / `--by`. */
function Glyph({ k }: { k: string }) {
  const i = GLYPH_ORDER.indexOf(k);
  const m = -((GLYPH_CELL_W - GLYPH_W[k]) / 2) + 0.06;
  return <i className="gn__g" style={{ margin: `0 ${m.toFixed(3)}em`, "--bx": `${(i % 6) * 20}%`, "--by": `${Math.floor(i / 6) * 20}%` }} />;
}

/* Capitalis Oasis'te olmayan aksanlı büyük harfler (referans v4 monart-giftnote.js DIA.roma): harf fontun kendi
   taban harfiyle yazılır, işaret CSS ile çizilir (.gn__dia--*). Osmanlı (Mea Culpa) tüm Türkçe harfleri içerir. */
const DIA_ROMA: Record<string, [string, string]> = {
  Ş: ["S", "ced"], Ç: ["C", "ced"], Ğ: ["G", "brv"], İ: ["I", "dot"], Ö: ["O", "uml"], Ü: ["U", "uml"],
  É: ["E", "acu"], È: ["E", "grv"], Ê: ["E", "cir"], Ë: ["E", "uml"], À: ["A", "grv"], Â: ["A", "cir"],
  Î: ["I", "cir"], Ï: ["I", "uml"], Ô: ["O", "cir"], Û: ["U", "cir"], Ù: ["U", "grv"], Ÿ: ["Y", "uml"],
};

/** Roma ve Osmanlı notu: kelimeler satırda bölünmesin diye nowrap span'a alınır; Roma anıt yazısı büyük harf
    (tr) ve eksik aksanlar sentezlenir. Siparişe orijinal metin gider; bu yalnız önizleme. */
function scriptWords(txt: string, civ: Series): ComponentChildren {
  const roma = civ === "roma";
  const t = roma ? txt.toLocaleUpperCase("tr-TR") : txt;
  return t.split(" ").map((w, wi) => {
    const parts: ComponentChildren[] = [];
    let run = "";
    [...w].forEach((ch, ci) => {
      const m = roma ? DIA_ROMA[ch] : undefined;
      if (!m) {
        run += ch;
        return;
      }
      if (run) parts.push(run);
      run = "";
      parts.push(
        <span key={ci} className={`gn__dia gn__dia--${m[1]}`}>
          {m[0]}
        </span>,
      );
    });
    if (run) parts.push(run);
    return [wi > 0 ? " " : null, <span key={wi} className="gn__w">{parts}</span>];
  });
}

function fill(template: string, value: string): string {
  return template.replace("{seri}", value);
}

export const GiftNote = observer(function GiftNote({ allowed, doubleFace, papers, glyphMask, texts, saved, missing, onSave, onToast }: Props) {
  const [open, setOpen] = useState(false);
  // Pencere taslağı: açılışta kayıttan doldurulur, kaydedilmeden kapanırsa atılır.
  const [civ, setCiv] = useState<Series>(allowed[0] ?? "roma");
  const [text, setText] = useState("");
  const safeRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  useScrollLock(open);

  // Seçili yüzler değişince izin verilmeyen parşömenden ilk izinliye geç.
  const active: Series = allowed.includes(civ) ? civ : allowed[0] ?? "roma";
  useEffect(() => {
    if (active !== civ) setCiv(active);
  }, [active, civ]);

  const close = () => setOpen(false);
  const openModal = () => {
    setCiv(saved && allowed.includes(saved.civ) ? saved.civ : allowed[0] ?? "roma");
    setText(saved?.text ?? "");
    // Referans v4 yazıları yalnız burada yüklenir: Osmanlı Mea Culpa (yedek Rakkas, Google Fonts),
    // Roma gömülü Capitalis Oasis (yedek Cinzel, global.css'te). Gömülü font hazır olunca yeniden sığdır.
    ensureGoogleFont("Mea Culpa");
    ensureGoogleFont("Rakkas");
    void ensureEmbeddedFont(CAPITALIS_FONT_FAMILY, CAPITALIS_OASIS_TTF_BASE64, { weight: "400", style: "normal" }).then(() => fitRef.current());
    setOpen(true);
  };

  useEffect(() => {
    if (!open) return;
    // Açılınca kapatma düğmesine odaklan, kapanınca odağı açan düğmeye geri ver.
    const opener = document.activeElement as HTMLElement | null;
    closeRef.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      opener?.focus?.({ preventScroll: true });
    };
  }, [open]);

  const trimmed = text.trim();
  const misir = active === "misir";
  const glyphKeys = misir ? [...trimmed.replace(/\s+/g, "")].map(glyphKey).filter((k): k is string => !!k) : [];
  const stacked = misir && glyphKeys.length > 0 && glyphKeys.length < STACK_MAX;

  let content: ComponentChildren;
  if (stacked) {
    // 1–3 harf tek sütun; 4+ harf ikili satırlar, tek kalan harf alt ortada.
    const rows: string[][] = [];
    if (glyphKeys.length <= 3) glyphKeys.forEach((k) => rows.push([k]));
    else {
      for (let i = 0; i + 1 < glyphKeys.length; i += 2) rows.push([glyphKeys[i], glyphKeys[i + 1]]);
      if (glyphKeys.length % 2) rows.push([glyphKeys[glyphKeys.length - 1]]);
    }
    content = rows.map((r, ri) => (
      <span key={ri} className="gn__row">
        {r.map((k, ki) => <Glyph key={ki} k={k} />)}
      </span>
    ));
  } else if (misir) {
    const words = trimmed ? trimmed.split(/\s+/) : [];
    content = words.length ? (
      words.map((w, wi) => (
        <span key={wi} className="gn__word">
          {[...w].map((ch, ci) => {
            const k = glyphKey(ch);
            return k ? <Glyph key={ci} k={k} /> : null;
          })}
        </span>
      ))
    ) : (
      <span className="gn__ph">{texts.glyphPlaceholder}</span>
    );
  } else {
    // Roma: rakamlar Roma rakamı; Roma ve Osmanlı: 15 karakteri aşan kelime boşlukla bölünür, sonra yazıya göre
    // büyük harf ve aksan sentezi (scriptWords). Hepsi yalnız önizleme; siparişe yazılan metin değişmez.
    const shown = parchmentText(trimmed, active);
    content = shown ? scriptWords(shown, active) : <span className="gn__ph">{texts.placeholder}</span>;
  }

  /* Otomatik boyut: kısa not büyük, uzun not küçülerek güvenli alanı doldurur, asla taşmaz. */
  const fit = () => {
    const box = safeRef.current;
    const out = textRef.current;
    if (!open || !box || !out || !box.clientHeight) return;
    const max = misir ? (stacked ? 160 : 110) : 72;
    const fits = (s: number) => {
      out.style.fontSize = s + "px";
      if (out.scrollHeight > box.clientHeight + 0.5) return false;
      if (misir) {
        // Glif hücreleri negatif kenar boşluğuyla taşar; yalnız satır ve glif kutularını ölç.
        const els = out.querySelectorAll(".gn__row, .gn__g");
        let w = 0;
        els.forEach((el) => (w = Math.max(w, el.getBoundingClientRect().width)));
        return w <= box.clientWidth + 0.5;
      }
      return out.scrollWidth <= box.clientWidth + 0.5;
    };
    if (fits(max)) return;
    let lo = 8;
    let hi = max;
    for (let i = 0; i < 12; i++) {
      const m = (lo + hi) / 2;
      if (fits(m)) lo = m;
      else hi = m;
    }
    out.style.fontSize = lo + "px";
  };
  const fitRef = useRef(fit);
  fitRef.current = fit;

  useLayoutEffect(() => {
    fit();
  });
  useEffect(() => {
    const run = () => fitRef.current();
    const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(run) : null;
    if (ro && safeRef.current) ro.observe(safeRef.current);
    window.addEventListener("resize", run);
    // Mea Culpa / Rakkas / Capitalis sonradan inince yeniden ölç.
    document.fonts?.addEventListener?.("loadingdone", run);
    return () => {
      ro?.disconnect();
      window.removeEventListener("resize", run);
      document.fonts?.removeEventListener?.("loadingdone", run);
    };
  }, []);

  const save = () => {
    if (!trimmed) return;
    onSave({ civ: active, text: trimmed });
    onToast(texts.savedToast);
    close();
  };

  /* Kart: kayıtlı notun parşömeni (izinsiz kaldıysa ilk izinli; sipariş de böyle yazılır) */
  const savedCiv: Series | null = saved ? (allowed.includes(saved.civ) ? saved.civ : allowed[0] ?? null) : null;
  const savedLine = saved && savedCiv ? fill(texts.savedText, texts.seriesNames[savedCiv]) : "";
  const excerpt = saved ? (saved.text.length > EXCERPT_LEN ? `${saved.text.slice(0, EXCERPT_LEN).trimEnd()}…` : saved.text) : "";

  const names = allowed.map((s) => texts.seriesNames[s]).join(` ${texts.and} `);
  const rule = [doubleFace ? texts.facesDouble : texts.facesSingle, fill(allowed.length > 1 ? texts.ruleTwo : texts.ruleOne, names)].filter(Boolean).join(" · ");
  const paper = papers[active];
  const [t, r, b, l] = PAPER[active].safe;
  // Sınırı aşan öneri gösterilmez; tıklanınca alana sınırdan uzun metin yazılırdı (maxLength yalnız klavyeyi keser).
  const suggestions = texts.suggestions[active].filter((x) => x.t && x.t.length <= MAX_LEN);

  return (
    <div className="gn">
      <div className={cx("gn__card", saved && "is-saved", missing && !saved && "is-missing")}>
        {texts.eyebrow && <div className="gn__eyebrow">{texts.eyebrow}</div>}
        {saved ? (
          <>
            {savedLine && <p className="gn__card-saved">{savedLine}</p>}
            <p className="gn__card-quote">“{excerpt}”</p>
            <div className="gn__card-actions">
              <button type="button" className="mon-btn mon-btn--outline gn__card-btn" onClick={openModal}>{texts.editText}</button>
              <button type="button" className="mon-btn mon-btn--quiet" onClick={() => onSave(null)}>{texts.removeText}</button>
            </div>
          </>
        ) : (
          <>
            {texts.cardText && <p className="gn__card-text">{texts.cardText}</p>}
            <div className="gn__card-actions">
              <button type="button" className="mon-btn mon-btn--outline gn__card-btn" onClick={openModal}>{texts.openText}</button>
            </div>
          </>
        )}
      </div>

      <div className={cx("gnm", open && "is-open")} aria-hidden={!open}>
        <div className="gnm__backdrop" onClick={close} />
        <div className="gnm__panel" role="dialog" aria-modal="true" aria-labelledby="mon-gn-title">
          <button ref={closeRef} type="button" className="gnm__x" aria-label={texts.closeLabel} onClick={close} tabIndex={open ? 0 : -1}>
            ×
          </button>

          <div className="gnm__stage">
            <div
              className={cx("gn__sheet", `gn__sheet--${active}`)}
              style={{
                aspectRatio: PAPER[active].ar,
                ...(paper ? { "--paper": `url("${paper}")` } : {}),
                ...(glyphMask ? { "--glyph": `url("${glyphMask}")` } : {}),
              }}
            >
              {/* Mısır UV (gece/fosfor) düğmesi referans v4'te kaldırıldı. */}
              <div className="gn__safe" ref={safeRef} style={{ inset: `${t}% ${r}% ${b}% ${l}%` }}>
                <div ref={textRef} className={cx("gn__text", `gn__text--${active}`, stacked && "gn__text--stack")}>
                  {content}
                </div>
              </div>
            </div>
          </div>

          <div className="gnm__form">
            {texts.eyebrow && <div className="gn__eyebrow">{texts.eyebrow}</div>}
            <h3 className="gn__title" id="mon-gn-title">{texts.title}</h3>
            {rule && <p className="gn__rule">{rule}</p>}

            <div className="gn__tabs">
              {ORDER.map((s) => {
                const on = allowed.includes(s);
                return (
                  <button key={s} type="button" className={cx("gn__tab", s === active && "is-active")} aria-pressed={s === active} disabled={!on} onClick={() => setCiv(s)}>
                    <span className="gn__tab-name">{texts.seriesNames[s]}</span>
                    <span className="gn__tab-sub">{on ? texts.subs[s] : texts.lockedSub}</span>
                    {!on && <span className="gn__tab-lock" aria-hidden="true" />}
                  </button>
                );
              })}
            </div>

            <label className="gn__label" htmlFor="mon-gn-input">{texts.inputLabel}</label>
            <textarea
              id="mon-gn-input"
              className="gn__input"
              rows={4}
              maxLength={MAX_LEN}
              placeholder={texts.inputPlaceholder}
              value={text}
              onInput={(e) => setText((e.target as HTMLTextAreaElement).value)}
            />
            <div className="gn__count">{text.length} / {MAX_LEN}</div>
            {/* Öneriler sayaçtan sonra, "Notu Kaydet"ten önce (referans v4) */}
            {suggestions.length > 0 && (
              <div className="gn__sugg">
                {texts.suggLabel && <div className="gn__label">{texts.suggLabel}</div>}
                {suggestions.map((x, i) => (
                  <button key={i} type="button" className="gn__sugg-item" onClick={() => setText(x.t)}>
                    <span className="gn__sugg-t">{x.t}</span>
                    {x.s && <span className="gn__sugg-s">{x.s}</span>}
                  </button>
                ))}
              </div>
            )}
            <button type="button" className="mon-btn mon-btn--gold mon-btn--block" disabled={!trimmed} onClick={save}>{texts.saveText}</button>
          </div>
        </div>
      </div>
    </div>
  );
});

export default GiftNote;
