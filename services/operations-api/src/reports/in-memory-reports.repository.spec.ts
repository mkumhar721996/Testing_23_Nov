import { InMemoryReportsRepository } from './in-memory-reports.repository';
import { describeReportsRepository } from './reports.repository.contract';

describeReportsRepository('in-memory', async () => {
  const repo = new InMemoryReportsRepository();
  return { repo, seed: (data) => repo.seed(data) };
});
