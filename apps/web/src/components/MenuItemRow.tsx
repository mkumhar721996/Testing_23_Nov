import { useState } from 'react';
import type { MenuItem } from '../api/restaurants';
import { formatCents } from '../lib/money';
import { QuantityStepper } from './QuantityStepper';

export function MenuItemRow({
  item,
  onAdd,
}: {
  item: MenuItem;
  onAdd?: (item: MenuItem, quantity: number) => void;
}) {
  const [quantity, setQuantity] = useState(1);
  return (
    <li className="menu-item" data-unavailable={!item.isAvailable}>
      <div>
        <div className="menu-item-name">{item.name}</div>
        {item.description && <div className="text-sm text-muted">{item.description}</div>}
        {!item.isAvailable && <span className="badge badge-warning">Unavailable</span>}
        {item.isAvailable && onAdd && (
          <div className="add-to-cart">
            <QuantityStepper name={item.name} value={quantity} onChange={setQuantity} />
            <button className="btn btn-secondary btn-sm" type="button" onClick={() => onAdd(item, quantity)}>
              Add to cart
            </button>
          </div>
        )}
      </div>
      <div className="menu-item-price">{formatCents(item.priceCents)}</div>
    </li>
  );
}
