import { describeCartRepository } from './cart.repository.contract';
import { InMemoryCartRepository } from './in-memory-cart.repository';

describeCartRepository('in-memory', async () => ({
  repo: new InMemoryCartRepository(),
  restaurantId: 'r1',
  itemIds: ['i1', 'i2'],
}));
