export interface CartLine {
  itemId: string;
  name: string;
  unitPriceCents: number;
  quantity: number;
  lineTotalCents: number;
}

export interface CartView {
  restaurant: { id: string; name: string } | null;
  lines: CartLine[];
  itemCount: number;
  subtotalCents: number;
}
