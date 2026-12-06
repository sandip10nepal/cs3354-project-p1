import http from 'node:http';
import request from 'supertest';
import { WebSocket } from 'ws';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { setupWebSocket } from '../src/ws.js';
import { createTestPool } from './testDb.js';

function connectWsClient(port) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    const messages = [];
    const waiters = [];

    ws.on('message', (raw) => {
      const parsed = JSON.parse(raw.toString());
      if (waiters.length > 0) {
        const waiter = waiters.shift();
        waiter(parsed);
      } else {
        messages.push(parsed);
      }
    });

    ws.nextMessage = (timeoutMs = 5000) => {
      if (messages.length > 0) {
        return Promise.resolve(messages.shift());
      }
      return new Promise((res, rej) => {
        const timer = setTimeout(() => {
          rej(new Error(`Timed out waiting for WebSocket message after ${timeoutMs}ms`));
        }, timeoutMs);
        waiters.push((msg) => {
          clearTimeout(timer);
          res(msg);
        });
      });
    };

    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

describe('Toulene Live Table Order-to-Kitchen Loop', () => {
  let pool;
  let server;
  let port;
  let app;

  beforeAll(async () => {
    pool = await createTestPool();
    let broadcaster = () => {};
    app = createApp({
      pool,
      broadcast: (payload) => broadcaster(payload),
    });

    server = http.createServer(app);
    const { broadcast } = setupWebSocket(server);
    broadcaster = broadcast;

    await new Promise((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        port = server.address().port;
        resolve();
      });
    });
  });

  beforeEach(async () => {
    await pool.query('TRUNCATE TABLE order_items, orders RESTART IDENTITY CASCADE');
  });

  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
    await pool.end();
  });

  it('FR-07 & FR-09 / QR-01: submits valid order, persists to PostgreSQL, and broadcasts ORDER_CREATED within 5s', async () => {
    const kdsClient = await connectWsClient(port);

    try {
      const res = await request(server)
        .post('/api/orders')
        .send({
          tableNumber: 1,
          items: [
            { itemId: 1, quantity: 2, specialRequests: 'No onions' },
            { itemId: 5, quantity: 1, specialRequests: '' },
          ],
        });

      expect(res.status).toBe(201);
      expect(res.body.tableNumber).toBe(1);
      expect(res.body.status).toBe('queued');
      expect(res.body.items).toHaveLength(2);
      expect(res.body.items[0]).toMatchObject({
        itemId: 1,
        name: 'Truffle Smash Burger',
        quantity: 2,
        specialRequests: 'No onions',
      });

      const wsEvent = await kdsClient.nextMessage(5000);
      expect(wsEvent.type).toBe('ORDER_CREATED');
      expect(wsEvent.order.orderId).toBe(res.body.orderId);
      expect(wsEvent.order.status).toBe('queued');
      expect(wsEvent.order.items).toHaveLength(2);

      const listRes = await request(server).get('/api/orders');
      expect(listRes.status).toBe(200);
      expect(listRes.body).toHaveLength(1);
      expect(listRes.body[0].orderId).toBe(res.body.orderId);
    } finally {
      kdsClient.close();
    }
  });

  it('FR-07: rejects empty orders and unoccupied tables with 400', async () => {
    const emptyOrderRes = await request(server)
      .post('/api/orders')
      .send({ tableNumber: 1, items: [] });
    expect(emptyOrderRes.status).toBe(400);

    // Table 3 is seeded as 'available'
    const unoccupiedRes = await request(server)
      .post('/api/orders')
      .send({
        tableNumber: 3,
        items: [{ itemId: 1, quantity: 1 }],
      });
    expect(unoccupiedRes.status).toBe(400);
  });

  it('FR-10, FR-11 & FR-12: advances queued -> preparing -> ready -> served, broadcasts updates, and excludes served orders', async () => {
    const wsClient = await connectWsClient(port);

    try {
      const createRes = await request(server)
        .post('/api/orders')
        .send({
          tableNumber: 2,
          items: [{ itemId: 3, quantity: 1, specialRequests: 'Medium rare' }],
        });
      expect(createRes.status).toBe(201);
      const orderId = createRes.body.orderId;

      const createdEvent = await wsClient.nextMessage(5000);
      expect(createdEvent.type).toBe('ORDER_CREATED');

      // Invalid transition queued -> ready should be rejected
      const invalidRes = await request(server)
        .patch(`/api/orders/${orderId}/status`)
        .send({ status: 'ready' });
      expect(invalidRes.status).toBe(400);

      for (const nextStatus of ['preparing', 'ready', 'served']) {
        const patchRes = await request(server)
          .patch(`/api/orders/${orderId}/status`)
          .send({ status: nextStatus });

        expect(patchRes.status).toBe(200);
        expect(patchRes.body.status).toBe(nextStatus);

        const wsEvent = await wsClient.nextMessage(5000);
        expect(wsEvent.type).toBe('ORDER_STATUS_UPDATED');
        expect(wsEvent.order.orderId).toBe(orderId);
        expect(wsEvent.order.status).toBe(nextStatus);
      }

      const activeRes = await request(server).get('/api/orders');
      expect(activeRes.status).toBe(200);
      expect(activeRes.body).toEqual([]);
    } finally {
      wsClient.close();
    }
  });

  it('QR-05: orders committed to PostgreSQL remain intact across a newly initialized app instance', async () => {
    const createRes = await request(server)
      .post('/api/orders')
      .send({
        tableNumber: 4,
        items: [{ itemId: 2, quantity: 3, specialRequests: 'Extra lemon' }],
      });
    expect(createRes.status).toBe(201);
    const createdId = createRes.body.orderId;

    // Spin up a brand-new Express app instance against the same database pool
    const restartedApp = createApp({ pool });
    const fetchRes = await request(restartedApp).get('/api/orders');

    expect(fetchRes.status).toBe(200);
    expect(fetchRes.body).toHaveLength(1);
    expect(fetchRes.body[0].orderId).toBe(createdId);
    expect(fetchRes.body[0].tableNumber).toBe(4);
    expect(fetchRes.body[0].items[0].specialRequests).toBe('Extra lemon');
  });
});
