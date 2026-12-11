import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    // Every test file opens the same embedded database folder (./pgdata-test),
    // so files must run one at a time instead of in parallel workers.
    fileParallelism: false,
    // Report coverage for application code only, not the S-01 benchmark.
    coverage: { include: ['src/**'] },
  },
});
