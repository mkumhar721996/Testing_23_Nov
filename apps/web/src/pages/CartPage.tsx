import { useState, type ChangeEvent } from 'react';
import { Link } from 'react-router';
import { signIn, useSignedIn } from '../auth/session';
import ComingSoonToast from '../components/ComingSoonToast';
import { Icon } from '../components/Icon';
import type { CartLine, CartView } from '../cart/types';
import { useCart } from '../cart/useCart';
import { formatCents } from '../lib/money';

const MAX_QUANTITY = 99;

function Frame({ restaurantId, children }: { restaurantId?: string; children: React.ReactNode }) {
  return (
    <div className="page" data-layout="split">
      <header className="page-header">
        <div className="page-title">
          <nav aria-label="Breadcrumb">
            <ol className="breadcrumb">
              <li>
                <Link to="/restaurants">Restaurants</Link>
              </li>
              <li aria-current="page">Cart</li>
            </ol>
          </nav>
          <h1>Your cart</h1>
        </div>
        <div className="page-actions">
          <Link className="btn btn-secondary" to={restaurantId ? `/restaurants/${restaurantId}` : '/restaurants'}>
            Add more items
          </Link>
        </div>
      </header>
      <div className="page-body">{children}</div>
    </div>
  );
}

function CartRow({
  line,
  onQuantity,
  onRemove,
}: {
  line: CartLine;
  onQuantity: (quantity: number) => void;
  onRemove: () => void;
}) {
  const typed = (event: ChangeEvent<HTMLInputElement>) => {
    if (event.target.value === '') return; // still typing
    const value = Math.trunc(Number(event.target.value));
    if (Number.isNaN(value)) return;
    onQuantity(Math.min(MAX_QUANTITY, Math.max(0, value)));
  };
  return (
    <div className="cart-row">
      <div>
        <h3>{line.name}</h3>
        <p>{`${formatCents(line.unitPriceCents)} each`}</p>
      </div>
      <div className="qty" role="group" aria-label={`Quantity of ${line.name}`}>
        <button
          className="btn btn-secondary"
          type="button"
          aria-label={`Decrease quantity of ${line.name}`}
          onClick={() => onQuantity(line.quantity - 1)}
        >
          −
        </button>
        <input
          className="input"
          type="number"
          inputMode="numeric"
          min={0}
          max={MAX_QUANTITY}
          value={line.quantity}
          aria-label={`Quantity of ${line.name}`}
          onChange={typed}
        />
        <button
          className="btn btn-secondary"
          type="button"
          aria-label={`Increase quantity of ${line.name}`}
          disabled={line.quantity >= MAX_QUANTITY}
          onClick={() => onQuantity(line.quantity + 1)}
        >
          +
        </button>
      </div>
      <span className="cart-price line-total">{formatCents(line.lineTotalCents)}</span>
      <button className="btn btn-ghost btn-sm cart-remove" type="button" onClick={onRemove}>
        <Icon name="trash" />
        {`Remove ${line.name}`}
      </button>
    </div>
  );
}

function CartContents({
  cart,
  onQuantity,
  onRemove,
}: {
  cart: CartView;
  onQuantity: (line: CartLine, quantity: number) => void;
  onRemove: (line: CartLine) => void;
}) {
  return (
    <div className="cart-layout">
      <section className="card card-flush" aria-labelledby="cart-from">
        <div className="cart-from">
          <h2 id="cart-from">{`From ${cart.restaurant?.name ?? ''}`}</h2>
          <p>A cart holds items from one restaurant.</p>
        </div>
        {cart.lines.map((line) => (
          <CartRow
            key={line.itemId}
            line={line}
            onQuantity={(q) => onQuantity(line, q)}
            onRemove={() => onRemove(line)}
          />
        ))}
      </section>
      <aside className="card stack" aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="summary-heading">
          Order summary
        </h2>
        <div className="summary-row">
          <span>{`${cart.itemCount} ${cart.itemCount === 1 ? 'item' : 'items'}`}</span>
        </div>
        <hr className="divider" />
        <div className="summary-row">
          <span>Items subtotal</span>
          <span className="summary-total" aria-live="polite" aria-atomic="true">
            {formatCents(cart.subtotalCents)}
          </span>
        </div>
        <p className="summary-note">Delivery or pickup details and payment come next.</p>
        <button className="btn btn-primary btn-lg" type="button" disabled>
          Continue to checkout
        </button>
      </aside>
    </div>
  );
}

export default function CartPage() {
  const signedIn = useSignedIn();
  const { state, retry, changeQuantity, remove } = useCart(signedIn);
  const [toast, setToast] = useState<string | null>(null);

  if (!signedIn) {
    return (
      <Frame>
        <div className="card">
          <div className="empty-state">
            <h3>Sign in to see your cart</h3>
            <p>Your cart is saved to your account.</p>
            <button className="btn btn-primary" type="button" onClick={() => signIn()}>
              Sign in
            </button>
          </div>
        </div>
      </Frame>
    );
  }

  if (state.status === 'loading') {
    return (
      <Frame>
        <div className="cart-layout" aria-busy="true">
          <div className="card card-flush">
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
          </div>
          <div className="card stack">
            <div className="skeleton skeleton-row" />
            <div className="skeleton skeleton-row" />
          </div>
        </div>
      </Frame>
    );
  }

  if (state.status === 'error') {
    return (
      <Frame>
        <div className="alert alert-danger" role="alert">
          <div className="stack stack-sm">
            <strong>We couldn't load your cart</strong>
            <span>Your items are safe. Check your connection and try again.</span>
            <div>
              <button className="btn btn-secondary btn-sm" type="button" onClick={retry}>
                Try again
              </button>
            </div>
          </div>
        </div>
      </Frame>
    );
  }

  const { cart } = state;
  const onQuantity = (line: CartLine, quantity: number) => {
    void changeQuantity(line.itemId, quantity).then(() => {
      if (quantity === 0) setToast(`${line.name} removed from your cart`);
    });
  };
  const onRemove = (line: CartLine) => {
    void remove(line.itemId).then(() => setToast(`${line.name} removed from your cart`));
  };

  return (
    <Frame restaurantId={cart.restaurant?.id}>
      {cart.lines.length === 0 ? (
        <div className="card">
          <div className="empty-state">
            <h3>Your cart is empty</h3>
            <p>Items you add from a restaurant will show up here.</p>
            <Link className="btn btn-primary" to="/restaurants">
              Browse the menu
            </Link>
          </div>
        </div>
      ) : (
        <CartContents cart={cart} onQuantity={onQuantity} onRemove={onRemove} />
      )}
      <ComingSoonToast message={toast} onDismiss={() => setToast(null)} />
    </Frame>
  );
}
