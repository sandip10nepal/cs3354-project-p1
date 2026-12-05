import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import pg from 'pg';

const { Pool } = pg;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');

function createPglitePoolAdapter(dataDir) {
  const pglite = new PGlite(dataDir);
  let txLock = Promise.resolve();

  async function runQuery(sql, params) {
    await pglite.waitReady;
    if (!params || params.length === 0) {
      const results = await pglite.exec(sql);
      const last = results[results.length - 1] || { rows: [], affectedRows: 0 };
      return {
        rows: last.rows ?? [],
        rowCount: last.rows ? last.rows.length : (last.affectedRows ?? 0),
      };
    }
    const res = await pglite.query(sql, params);
    return {
      rows: res.rows ?? [],
      rowCount: res.rows ? res.rows.length : (res.affectedRows ?? 0),
    };
  }

  return {
    isPglite: true,
    dataDir,
    query: runQuery,
    async connect() {
      let releaseLock;
      const prevLock = txLock;
      txLock = new Promise((resolve) => {
        releaseLock = resolve;
      });
      await prevLock;

      let released = false;
      return {
        query: runQuery,
        release() {
          if (!released) {
            released = true;
            releaseLock();
          }
        },
      };
    },
    async end() {
      await pglite.close();
    },
  };
}

/**
 * Create a database pool:
 * - Uses external PostgreSQL via `pg` when DATABASE_URL is set.
 * - Defaults to filesystem-persisted PGlite (./pgdata, or ./pgdata-test in test mode).
 */
export function createPool(connectionString = process.env.DATABASE_URL) {
  if (connectionString && connectionString.trim().length > 0) {
    return new Pool({ connectionString });
  }

  const folderName = process.env.NODE_ENV === 'test' ? 'pgdata-test' : 'pgdata';
  const dataDir = path.join(REPO_ROOT, folderName);
  return createPglitePoolAdapter(dataDir);
}

/**
 * Read db/init.sql from the repository root and execute it idempotently.
 */
export async function initSchema(pool) {
  const initSqlPath = path.join(REPO_ROOT, 'db', 'init.sql');
  const sql = await fs.readFile(initSqlPath, 'utf8');
  await pool.query(sql);
}
