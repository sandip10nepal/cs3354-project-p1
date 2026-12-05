import 'dotenv/config';
import { createPool, initSchema } from './pool.js';

async function main() {
  const pool = createPool();
  try {
    await initSchema(pool);
    console.log('Database schema initialized and seeded successfully.');
  } finally {
    await pool.end();
  }
}

main().catch((err) => {
  console.error('Failed to initialize database:', err);
  process.exit(1);
});
