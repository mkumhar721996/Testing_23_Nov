import type { CartItem } from '../api/cart';
import { formatCents } from '../lib/money';
import { Icon } from './Icon';
import { MAX_QUANTITY, QuantityStepper } from './QuantityStepper';

export function CartItemRow({
  item,
  onQuantityChange,
  onRemove,
}: {
  item: CartItem;
  onQuantityChange: (quantity: number) => void;
  onRemove: () => void;
}) {
  return (
    <li className="cart-row" aria-label={item.name}>
      <div>
        <div className="cart-row-name">{item.name}</div>
        <div className="cart-row-meta">
          {item.description && <span>{item.description}</span>}
          <span>{`${formatCents(item.priceCents)} each`}</span>
          {item.priceCents !== item.addedPriceCents && (
            <span className="badge badge-warning">{`Price updated from ${formatCents(item.addedPriceCents)}`}</span>
          )}
          {item.quantity >= MAX_QUANTITY && <span className="badge badge-info">Maximum 99</span>}
        </div>
      </div>
      <QuantityStepper name={item.name} value={item.quantity} onChange={onQuantityChange} />
      <div className="cart-row-total">{formatCents(item.lineTotalCents)}</div>
      <button
        className="btn btn-ghost btn-icon remove"
        type="button"
        aria-label={`Remove ${item.name} from cart`}
        title={`Remove ${item.name} from cart`}
        onClick={onRemove}
      >
        <Icon name="trash" />
      </button>
    </li>
  );
}
