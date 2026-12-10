import { Link } from 'react-router';
import type { MenuItem } from '../api/restaurants';
import { formatCents } from '../lib/money';

export function MenuItemRow({ item, to }: { item: MenuItem; to?: string }) {
  return (
    <li className="menu-item" data-unavailable={!item.isAvailable}>
      <div>
        <div className="menu-item-name">{to ? <Link to={to}>{item.name}</Link> : item.name}</div>
        {item.description && <div className="text-sm text-muted">{item.description}</div>}
        {!item.isAvailable && <span className="badge badge-warning">Unavailable</span>}
      </div>
      <div className="menu-item-price">{formatCents(item.priceCents)}</div>
    </li>
  );
}
