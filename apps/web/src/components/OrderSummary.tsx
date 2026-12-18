import { Link } from 'react-router';
import type { Cart } from '../api/cart';
import { formatCents } from '../lib/money';

export function OrderSummary({
  cart,
  onPlaceOrder,
  placing,
}: {
  cart: Cart;
  onPlaceOrder: () => void;
  placing: boolean;
}) {
  const restaurant = cart.restaurant;
  const closed = restaurant ? !restaurant.isOpen : false;
  return (
    <aside className="card stack" aria-label="Order summary">
      <h2 className="sum-heading">Order summary</h2>
      <div className="sum-line">
        <span>{`Items (${cart.itemCount})`}</span>
        <span>{formatCents(cart.subtotalCents)}</span>
      </div>
      <div className="sum-line">
        <span>Delivery fee</span>
        <span>{formatCents(cart.deliveryFeeCents)}</span>
      </div>
      <hr className="divider sum-divider" />
      <div className="sum-line sum-total">
        <span>Total</span>
        <span>{formatCents(cart.totalCents)}</span>
      </div>
      {cart.note && <p className="field-hint">Your note is sent with the order.</p>}
      <div className="sum-actions">
        <button
          className="btn btn-primary btn-lg"
          type="button"
          aria-disabled={closed || placing || undefined}
          aria-describedby={closed ? 'closed-why' : undefined}
          onClick={() => !closed && !placing && onPlaceOrder()}
        >
          {placing ? 'Placing order' : 'Place order'}
        </button>
        {closed && restaurant && (
          <span id="closed-why" className="field-error">
            {`${restaurant.name} is closed, so the order can't be placed yet.`}
          </span>
        )}
        {restaurant && (
          <Link className="btn btn-ghost" to={`/restaurants/${restaurant.id}`}>
            Add more items
          </Link>
        )}
      </div>
    </aside>
  );
}
