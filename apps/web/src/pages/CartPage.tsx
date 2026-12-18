import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router';
import type { Cart, CartItem } from '../api/cart';
import { useCart } from '../cart/useCart';
import ComingSoonToast, { useComingSoon } from '../components/ComingSoonToast';
import { CartItemRow } from '../components/CartItemRow';
import { Icon } from '../components/Icon';
import { OrderSummary } from '../components/OrderSummary';

const NOTE_MAX_LENGTH = 200;
const UNDO_TOAST_MS = 6000;

interface Refused {
  name: string;
  restaurant: string;
}

function PageFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="page container" data-layout="split">
      <div className="page-header">
        <div className="page-title">
          <h1 className="cart-title">Your cart</h1>
          <p className="text-muted">Review your items before you place the order.</p>
        </div>
      </div>
      <div className="page-body stack">{children}</div>
    </div>
  );
}

function NoteCard({ note, onSave }: { note: string; onSave: (note: string) => Promise<unknown> }) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');

  if (note && !editing) {
    return (
      <div className="card field">
        <span className="field-label">Note to the restaurant</span>
        <p className="note-saved">{note}</p>
        <div>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              setDraft(note);
              setEditing(true);
            }}
          >
            Edit note
          </button>
        </div>
      </div>
    );
  }
  return (
    <div className="card field">
      <label>
        Note to the restaurant (optional)
        <textarea
          className="textarea note-input"
          maxLength={NOTE_MAX_LENGTH}
          placeholder="Allergies, no onions, ring the bell"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
        />
      </label>
      <span className="field-hint">One note per order, up to {NOTE_MAX_LENGTH} characters.</span>
      <div>
        <button
          className="btn btn-secondary btn-sm"
          type="button"
          onClick={() => onSave(draft).then(() => setEditing(false))}
        >
          Save note
        </button>
      </div>
    </div>
  );
}

function CartBody({
  cart,
  removed,
  refused,
  actions,
}: {
  cart: Cart;
  removed: Cart['removed'];
  refused: Refused | undefined;
  actions: ReturnType<typeof useCart>;
}) {
  const [placing, setPlacing] = useState(false);
  const [failed, setFailed] = useState(false);
  const [undo, setUndo] = useState<CartItem | null>(null);
  const comingSoon = useComingSoon();
  const restaurant = cart.restaurant;
  const closed = restaurant ? !restaurant.isOpen : false;

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_TOAST_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  const run = async (change: Promise<unknown>) => {
    setFailed(false);
    try {
      await change;
    } catch {
      setFailed(true);
    }
  };

  const placeOrder = async () => {
    setPlacing(true);
    setFailed(false);
    try {
      if (await actions.placeOrder()) comingSoon.show('Checkout');
    } catch {
      setFailed(true);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <>
      {refused && (
        <div className="alert alert-warning" role="alert">
          <Icon name="flag" />
          <div>
            <strong>{`${refused.name} wasn't added`}</strong>
            <div>
              {restaurant
                ? `Your cart holds items from ${restaurant.name}. A cart can hold one restaurant at a time, so ${refused.restaurant} items can't be added to it. Your cart is unchanged.`
                : `A cart can hold one restaurant at a time. Your cart is unchanged.`}
            </div>
          </div>
        </div>
      )}
      {removed.length > 0 && (
        <div className="alert alert-warning" role="alert">
          <Icon name="flag" />
          <div>
            {removed.map((item) => (
              <div key={item.menuItemId}>
                <strong>{`${item.name} was removed`}</strong>
                <div>{`${item.name} is no longer available and was removed from your cart.`}</div>
              </div>
            ))}
          </div>
        </div>
      )}
      {failed && (
        <div className="alert alert-danger" role="alert">
          <Icon name="flag" />
          <div>
            <strong>We couldn't update your cart</strong>
            <div>Your cart is unchanged. Try again in a moment.</div>
          </div>
        </div>
      )}
      {closed && restaurant && (
        <div className="alert alert-danger" role="alert">
          <Icon name="clock" />
          <div>
            <strong>{`${restaurant.name} is closed`}</strong>
            <div>Your items are saved in the cart. You can place the order once the restaurant reopens.</div>
          </div>
        </div>
      )}

      {restaurant && cart.items.length > 0 ? (
        <div className="cart-layout">
          <div className="stack">
            <div className="card">
              <div className="card-header">
                <div className="rest-head">
                  <h2 className="rest-name">{restaurant.name}</h2>
                  <span className={`badge ${closed ? 'badge-danger' : 'badge-success'}`}>
                    {closed ? 'Closed' : 'Open'}
                  </span>
                  <span className="text-sm text-muted">{`${restaurant.cuisine}, ${restaurant.hoursLabel}`}</span>
                </div>
              </div>
              <ul className="cart-list" aria-label={`Items from ${restaurant.name}`}>
                {cart.items.map((item) => (
                  <CartItemRow
                    key={item.menuItemId}
                    item={item}
                    onQuantityChange={(quantity) => run(actions.setQuantity(item.menuItemId, quantity))}
                    onRemove={() =>
                      run(actions.remove(item.menuItemId).then(() => setUndo(item)))
                    }
                  />
                ))}
              </ul>
            </div>
            <NoteCard note={cart.note} onSave={(note) => actions.saveNote(note)} />
          </div>
          <OrderSummary cart={cart} onPlaceOrder={placeOrder} placing={placing} />
        </div>
      ) : (
        <div className="card">
          <div className="empty-state">
            <Icon name="store" size="lg" />
            <h2 className="rest-name">Your cart is empty</h2>
            <p>Add dishes from a restaurant menu and they will show up here with their total.</p>
            <Link className="btn btn-primary" to="/restaurants">
              Browse restaurants
            </Link>
          </div>
        </div>
      )}

      {undo && (
        <div className="toast cart-toast" role="status">
          <span>{`${undo.name} removed from cart`}</span>
          <button
            className="btn btn-ghost btn-sm"
            type="button"
            onClick={() => {
              setUndo(null);
              run(actions.add(undo.menuItemId, undo.quantity));
            }}
          >
            Undo
          </button>
        </div>
      )}
      <ComingSoonToast message={comingSoon.message} onDismiss={comingSoon.dismiss} />
    </>
  );
}

export default function CartPage() {
  const actions = useCart();
  const location = useLocation();
  const refused = (location.state as { refused?: Refused } | null)?.refused;
  const { state, retry } = actions;

  if (state.status === 'loading') {
    return (
      <PageFrame>
        <div className="cart-layout" aria-busy="true">
          <div className="card">
            <div className="skeleton skel-row" />
            <div className="skeleton skel-row" />
            <div className="skeleton skel-row" />
          </div>
          <div className="card">
            <div className="skeleton skel-row" />
            <div className="skeleton skel-row" />
          </div>
        </div>
        <p role="status" className="text-muted">
          Checking prices and availability
        </p>
      </PageFrame>
    );
  }

  if (state.status === 'error') {
    return (
      <PageFrame>
        <div className="alert alert-danger" role="alert">
          <Icon name="flag" />
          <div>
            <strong>We couldn't check your cart</strong>
            <div>Prices and availability didn't load. Try again in a moment.</div>
          </div>
          <button className="btn btn-secondary" type="button" onClick={retry}>
            Try again
          </button>
        </div>
      </PageFrame>
    );
  }

  return (
    <PageFrame>
      <CartBody cart={state.cart} removed={state.removed} refused={refused} actions={actions} />
    </PageFrame>
  );
}
