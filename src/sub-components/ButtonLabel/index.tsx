interface Props {
  /** Şu an görünen etiket. */
  text: string;
  /** Düğmenin alabileceği bütün etiketler. Görünmeyenler yalnız yer tutar; etiket değişince genişlik zıplamaz. */
  states: Array<string | undefined>;
}

/** Metni duruma göre değişen (Gönder → Gönderiliyor…) `.mon-btn` etiketi. Renk ve punto global.css "BUTONLAR"dadır. */
export default function ButtonLabel({ text, states }: Props) {
  return (
    <span className="mon-btn__label">
      <span>{text}</span>
      {states.map((s) =>
        s && s !== text ? (
          <span key={s} className="mon-btn__reserve" aria-hidden="true">
            {s}
          </span>
        ) : null,
      )}
    </span>
  );
}
