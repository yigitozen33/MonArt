import { observer } from "@ikas/component-utils";
import { useEffect } from "preact/hooks";
import {
  cartStore,
  Router,
  withRoutePrefix,
  getIkasOrderTotalItemCount,
  getIkasOrderFormattedTotalFinalPrice,
  getCheckoutUrlFromCartStore,
  getIkasOrderFormattedTotalPrice,
  getIkasOrderDisplayedAdjustments,
  getOrderAdjustmentIsDecrement,
  formatCurrency,
  IkasImage,
  IkasStorefrontConfig,
} from "@ikas/bp-storefront";
import { useScrollLock } from "../../utils/theme-mode";
import { PouchLargeIcon } from "../Icons";
import CartLine, { CartLineTexts } from "../CartLine";
import CoinCheckoutButton from "../CoinCheckoutButton";
import CouponField, { CouponFieldTexts } from "../CouponField";

export interface CartDrawerTexts extends CartLineTexts {
  title: string;
  emptyText: string;
  emptyHint: string;
  emptyButtonText: string;
  totalLabel: string;
  subtotalLabel: string;
  discountLabel: string;
  coupon: CouponFieldTexts;
  checkoutButtonText: string;
  viewCartButtonText: string;
  closeLabel: string;
}

interface Props {
  open: boolean;
  onClose: () => void;
  texts: CartDrawerTexts;
  checkoutIcon?: IkasImage | null;
}

const CartDrawer = observer(function CartDrawer({ open, onClose, texts, checkoutIcon }: Props) {
  useScrollLock(open);

  // Modallarda olduğu gibi Esc çekmeceyi kapatır.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const cart = cartStore.cart;
  const lines = (cart?.orderLineItems ?? []).filter((item) => !item.deleted);
  const count = cart ? getIkasOrderTotalItemCount(cart) : 0;
  const isEmpty = lines.length === 0;
  // Referans tek "İndirim" satırı gösterir: kupon ve kampanya indirimlerinin toplamı.
  const discount = cart
    ? (getIkasOrderDisplayedAdjustments(cart) ?? []).filter(getOrderAdjustmentIsDecrement).reduce((sum, adj) => sum + adj.amount, 0)
    : 0;

  // Boş kesede de altbilgi görünür (referans): sepet yoksa toplam, vitrin para birimiyle ₺0.
  const routing = IkasStorefrontConfig.getCurrentRouting();
  const totalText = cart
    ? getIkasOrderFormattedTotalFinalPrice(cart)
    : routing?.currencyCode
      ? formatCurrency(0, routing.currencyCode, routing.currencySymbol ?? null)
      : "";

  const goCheckout = () => {
    if (isEmpty) return;
    // Giriş durumuna göre doğru checkout URL'ini döndürür (boş cart → "").
    const url = getCheckoutUrlFromCartStore(cartStore);
    if (url) window.location.href = url;
  };

  return (
    <div className={`kese${open ? " is-open" : ""}`} aria-hidden={!open}>
      <div className="kese__backdrop mon-backdrop" onClick={onClose} />
      <aside className="kese__panel mon-drawer" role="dialog" aria-modal="true" aria-label={texts.title}>
        <header className="kese__head">
          <h3 className="kese__title mon-h3">
            <span className="kese__title-text mon-gold-text">{texts.title}</span>
            {count > 0 && <span className="mon-count kese__count">{count}</span>}
          </h3>
          <button type="button" className="kese__close" aria-label={texts.closeLabel} onClick={onClose}>
            <span aria-hidden="true">×</span>
          </button>
        </header>

        {isEmpty ? (
          <div className="kese__empty">
            <PouchLargeIcon className="kese__empty-icon" />
            <p className="kese__empty-text">{texts.emptyText}</p>
            <p className="kese__empty-hint">{texts.emptyHint}</p>
            <button
              type="button"
              className="mon-btn mon-btn--gold kese__empty-btn"
              onClick={() => {
                onClose();
                Router.navigateToPage("INDEX");
              }}
            >
              {texts.emptyButtonText}
            </button>
          </div>
        ) : (
          <ul className="kese__list mon-scrollbar">
            {lines.map((item) => (
              <CartLine key={item.id} cart={cart!} item={item} texts={texts} variant="drawer" />
            ))}
          </ul>
        )}

        <footer className="kese__foot">
          <CouponField cart={cart} variant="drawer" id="kese-coupon" texts={texts.coupon} />
          {!isEmpty && discount > 0 && (
            <div className="kese__lines">
              <div className="kese__total kese__total--line">
                <span className="mon-label kese__total-label">{texts.subtotalLabel}</span>
                <span className="kese__sub">{getIkasOrderFormattedTotalPrice(cart!)}</span>
              </div>
              <div className="kese__total kese__total--line kese__total--save">
                <span className="mon-label kese__total-label">{texts.discountLabel}</span>
                <span className="kese__sub">−{formatCurrency(discount, cart!.currencyCode, cart!.currencySymbol)}</span>
              </div>
            </div>
          )}
          <div className="kese__total">
            <span className="mon-label kese__total-label">{texts.totalLabel}</span>
            <span className="kese__amount mon-gold-text">{totalText}</span>
          </div>
          <CoinCheckoutButton
            className="kese__checkout"
            text={texts.checkoutButtonText}
            icon={checkoutIcon}
            disabled={isEmpty}
            onClick={goCheckout}
          />
          {!isEmpty && (
            <a
              className="mon-btn mon-btn--quiet kese__view-cart"
              href={withRoutePrefix("/cart")}
              onClick={(e) => {
                e.preventDefault();
                onClose();
                Router.navigateToPage("CART");
              }}
            >
              {texts.viewCartButtonText}
            </a>
          )}
        </footer>
      </aside>
    </div>
  );
});

export default CartDrawer;
