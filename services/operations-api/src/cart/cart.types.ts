export interface RestaurantInfo {
  id: string;
  name: string;
  cuisine: string;
  isOpen: boolean;
  hoursLabel: string;
  deliveryFeeCents: number;
}

export interface CatalogueItem {
  id: string;
  name: string;
  description: string;
  priceCents: number;
  isAvailable: boolean;
  restaurantId: string;
}

export interface StoredCartRow {
  menuItemId: string;
  quantity: number;
  addedPriceCents: number;
}

export interface StoredCart {
  id: string;
  restaurantId: string | null;
  note: string;
  rows: StoredCartRow[];
}

export interface CartLine {
  menuItemId: string;
  name: string;
  description: string;
  priceCents: number;
  addedPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface CartView {
  id: string;
  restaurant: RestaurantInfo | null;
  items: CartLine[];
  /** Items dropped by this open because they became unavailable. */
  removed: { menuItemId: string; name: string }[];
  note: string;
  itemCount: number;
  subtotalCents: number;
  /** 0 for an empty cart, exactly one fee otherwise. */
  deliveryFeeCents: number;
  totalCents: number;
}
