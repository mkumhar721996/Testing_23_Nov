import { InMemoryTrendRepository } from './in-memory-trend.repository';
import { describeTrendRepository } from './trend.repository.contract';

describeTrendRepository('in-memory', async () => {
  const repo = new InMemoryTrendRepository();
  return { repo, seed: (data) => repo.seed(data) };
});
