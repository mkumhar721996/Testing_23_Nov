export interface CatalogItem {
  id: string;
  name: string;
  priceCents: number;
  isAvailable: boolean;
  restaurantId: string;
  restaurantName: string;
}

export interface CartLineView {
  itemId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface CartView {
  restaurant: { id: string; name: string } | null;
  lines: CartLineView[];
  itemCount: number;
  subtotalCents: number;
}

export class RestaurantConflictError extends Error {
  constructor(
    readonly currentRestaurant: string,
    readonly requestedRestaurant: string,
  ) {
    super('cart holds another restaurant');
  }
}
export class InvalidQuantityError extends Error {}
export class ItemNotFoundError extends Error {}
export class ItemUnavailableError extends Error {}
