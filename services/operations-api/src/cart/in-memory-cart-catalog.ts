import type { CartCatalog } from './cart-catalog';
import type { CatalogItem } from './cart.types';

export class InMemoryCartCatalog implements CartCatalog {
  constructor(private readonly items: CatalogItem[]) {}

  async findItems(itemIds: string[]): Promise<CatalogItem[]> {
    return this.items.filter((i) => itemIds.includes(i.id));
  }
}
