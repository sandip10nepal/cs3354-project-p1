import { createPool, initSchema } from '../src/db/pool.js';

/**
 * Initialize a test database pool using TEST_DATABASE_URL / DATABASE_URL if set,
 * or filesystem-persisted PGlite (./pgdata-test) when NODE_ENV === 'test'.
 */
export async function createTestPool() {
  const externalUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
  const pool = createPool(externalUrl);
  await initSchema(pool);
  await pool.query('TRUNCATE TABLE order_items, orders RESTART IDENTITY CASCADE');
  return pool;
}
