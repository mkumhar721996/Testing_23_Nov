import { beforeEach, describe, expect, it } from 'vitest';
import type { CartRepository } from './cart.repository';

export type CartRepositoryFixture = {
  repo: CartRepository;
  restaurantId: string;
  itemIds: [string, string];
};

// Shared contract: every CartRepository implementation (in-memory and PostgreSQL) must pass it.
export function describeCartRepository(name: string, setup: () => Promise<CartRepositoryFixture>) {
  describe(`CartRepository contract: ${name}`, () => {
    let fixture: CartRepositoryFixture;

    beforeEach(async () => {
      fixture = await setup();
    });

    it('loads an empty cart for a customer who has none', async () => {
      expect(await fixture.repo.load('c1')).toEqual({ restaurantId: null, lines: [] });
    });

    it('round-trips lines in added order', async () => {
      const { repo, restaurantId, itemIds } = fixture;
      const cart = {
        restaurantId,
        lines: [
          { itemId: itemIds[1], quantity: 2 },
          { itemId: itemIds[0], quantity: 5 },
        ],
      };
      await repo.save('c1', cart);
      expect(await repo.load('c1')).toEqual(cart);
    });

    it('replaces the whole cart on save', async () => {
      const { repo, restaurantId, itemIds } = fixture;
      await repo.save('c1', { restaurantId, lines: [{ itemId: itemIds[0], quantity: 1 }] });
      await repo.save('c1', { restaurantId, lines: [{ itemId: itemIds[1], quantity: 3 }] });
      expect((await repo.load('c1')).lines).toEqual([{ itemId: itemIds[1], quantity: 3 }]);
    });

    it('gives restaurantId null after saving an empty cart', async () => {
      const { repo, restaurantId, itemIds } = fixture;
      await repo.save('c1', { restaurantId, lines: [{ itemId: itemIds[0], quantity: 1 }] });
      await repo.save('c1', { restaurantId: null, lines: [] });
      expect(await repo.load('c1')).toEqual({ restaurantId: null, lines: [] });
    });

    it("never returns one customer's cart for another", async () => {
      const { repo, restaurantId, itemIds } = fixture;
      await repo.save('c1', { restaurantId, lines: [{ itemId: itemIds[0], quantity: 1 }] });
      expect(await repo.load('c2')).toEqual({ restaurantId: null, lines: [] });
    });
  });
}
