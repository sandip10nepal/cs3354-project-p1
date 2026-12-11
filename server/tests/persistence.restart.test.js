import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { createPool, initSchema } from '../src/db/pool.js';
import { createTestPool } from './testDb.js';

/**
 * T5 (QR-05 / QAS-03): submitted orders survive full database restarts.
 *
 * Oracle source: P2 QAS-03 response measure, "100% of ... 20 submitted orders
 * are intact after each of 5 restarts", and its response, "kitchen queue
 * entries ... are unchanged". Reservations are part of QAS-03 but were not
 * built, so only the order half is checked here.
 *
 * A "restart" here closes the database completely (pool.end()) and opens a new
 * pool from the files on disk, then runs the same startup steps as
 * server/src/index.js (createPool, initSchema, createApp). Unlike T4, no
 * connection or in-memory state is shared between the two sides of a restart.
 * It is a clean shutdown inside one Node process, not a killed process.
 */

const ORDER_COUNT = 20;
const RESTART_COUNT = 5;
const OCCUPIED_TABLES = [1, 2, 4]; // seeded as 'occupied' in db/init.sql
const AVAILABLE_ITEMS = [1, 2, 3, 4, 5]; // seeded with is_available = TRUE

// Expected values come from the inputs we send, never from a run of the code.
function buildOrderInput(i) {
  return {
    tableNumber: OCCUPIED_TABLES[i % OCCUPIED_TABLES.length],
    items: [
      {
        itemId: AVAILABLE_ITEMS[i % AVAILABLE_ITEMS.length],
        quantity: (i % 3) + 1,
        specialRequests: `restart-check order ${i + 1}`,
      },
    ],
  };
}

// Every 4th order is moved to 'preparing' so a non-default status is also checked.
function expectedStatus(i) {
  return i % 4 === 0 ? 'preparing' : 'queued';
}

async function startServer() {
  const pool = createPool();
  await initSchema(pool);
  return { pool, app: createApp({ pool }) };
}

describe('T5 QR-05: orders survive full database restarts (QAS-03)', () => {
  let pool;

  afterAll(async () => {
    if (pool) await pool.end();
  });

  it(`keeps all ${ORDER_COUNT} submitted orders intact across ${RESTART_COUNT} restarts`, async () => {
    // Start from an empty order table, then use the normal startup path.
    const cleanPool = await createTestPool();
    await cleanPool.end();
    let server = await startServer();
    pool = server.pool;

    const created = [];
    for (let i = 0; i < ORDER_COUNT; i += 1) {
      const res = await request(server.app).post('/api/orders').send(buildOrderInput(i));
      expect(res.status).toBe(201);
      created.push(res.body.orderId);
    }
    for (let i = 0; i < ORDER_COUNT; i += 1) {
      if (expectedStatus(i) === 'preparing') {
        const res = await request(server.app)
          .patch(`/api/orders/${created[i]}/status`)
          .send({ status: 'preparing' });
        expect(res.status).toBe(200);
      }
    }

    for (let restart = 1; restart <= RESTART_COUNT; restart += 1) {
      await pool.end();
      pool = null;
      server = await startServer();
      pool = server.pool;

      const res = await request(server.app).get('/api/orders');
      expect(res.status).toBe(200);
      expect(res.body, `order count after restart ${restart}`).toHaveLength(ORDER_COUNT);

      const byId = new Map(res.body.map((order) => [order.orderId, order]));
      for (let i = 0; i < ORDER_COUNT; i += 1) {
        const input = buildOrderInput(i);
        const order = byId.get(created[i]);
        expect(order, `order ${created[i]} missing after restart ${restart}`).toBeDefined();
        expect(order.tableNumber).toBe(input.tableNumber);
        expect(order.status).toBe(expectedStatus(i));
        expect(order.items).toHaveLength(1);
        expect(order.items[0].itemId).toBe(input.items[0].itemId);
        expect(order.items[0].quantity).toBe(input.items[0].quantity);
        expect(order.items[0].specialRequests).toBe(input.items[0].specialRequests);
      }
    }
  }, 120000);
});
