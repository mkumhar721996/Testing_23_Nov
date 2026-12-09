import type { MenuItem } from '../api/restaurants';
import { formatCents } from '../lib/money';

export function MenuItemRow({
  item,
  onAdd,
}: {
  item: MenuItem;
  onAdd?: (item: MenuItem) => void;
}) {
  return (
    <li className="menu-item" data-unavailable={!item.isAvailable}>
      <div>
        <div className="menu-item-name">{item.name}</div>
        {item.description && <div className="text-sm text-muted">{item.description}</div>}
        {!item.isAvailable && <span className="badge badge-warning">Unavailable</span>}
      </div>
      <div className="menu-item-actions">
        <div className="menu-item-price">{formatCents(item.priceCents)}</div>
        {onAdd && (
          <button
            className="btn btn-secondary"
            type="button"
            aria-label={`Add ${item.name} to cart`}
            disabled={!item.isAvailable}
            onClick={() => onAdd(item)}
          >
            Add
          </button>
        )}
      </div>
    </li>
  );
}
