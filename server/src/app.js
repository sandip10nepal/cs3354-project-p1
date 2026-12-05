import express from 'express';
import cors from 'cors';
import { fetchActiveOrders, fetchOrderById } from './ordersRepository.js';

const ALLOWED_TRANSITIONS = {
  queued: 'preparing',
  preparing: 'ready',
  ready: 'served',
};

function isPositiveInt(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * Create the Express application with injected PostgreSQL pool and WebSocket broadcaster.
 */
export function createApp({ pool, broadcast = () => {} }) {
  const app = express();
  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.get('/api/tables', async (_req, res, next) => {
    try {
      const result = await pool.query(
        'SELECT table_number, capacity, status FROM tables ORDER BY table_number ASC'
      );
      res.json(
        result.rows.map((row) => ({
          tableNumber: row.table_number,
          capacity: row.capacity,
          status: row.status,
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/menu', async (_req, res, next) => {
    try {
      const result = await pool.query(
        'SELECT item_id, name, price, is_available FROM menu_items WHERE is_available = TRUE ORDER BY item_id ASC'
      );
      res.json(
        result.rows.map((row) => ({
          itemId: row.item_id,
          name: row.name,
          price: Number(row.price),
          isAvailable: row.is_available,
        }))
      );
    } catch (err) {
      next(err);
    }
  });

  app.get('/api/orders', async (_req, res, next) => {
    try {
      const orders = await fetchActiveOrders(pool);
      res.json(orders);
    } catch (err) {
      next(err);
    }
  });

  app.post('/api/orders', async (req, res, next) => {
    const { tableNumber, items } = req.body ?? {};

    if (!isPositiveInt(tableNumber)) {
      return res.status(400).json({ error: 'tableNumber must be a positive integer.' });
    }

    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Order must include at least one item.' });
    }

    for (const item of items) {
      if (!item || !isPositiveInt(item.itemId) || !isPositiveInt(item.quantity)) {
        return res
          .status(400)
          .json({ error: 'Each item must have a positive integer itemId and quantity.' });
      }
    }

    const client = await pool.connect();
    let createdOrder = null;

    try {
      await client.query('BEGIN');

      const tableRes = await client.query(
        'SELECT table_number, status FROM tables WHERE table_number = $1',
        [tableNumber]
      );
      if (tableRes.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(400).json({ error: `Table ${tableNumber} does not exist.` });
      }
      if (tableRes.rows[0].status !== 'occupied') {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Table ${tableNumber} is '${tableRes.rows[0].status}', not 'occupied'.`,
        });
      }

      const uniqueItemIds = [...new Set(items.map((i) => i.itemId))];
      const menuRes = await client.query(
        'SELECT item_id, is_available FROM menu_items WHERE item_id = ANY($1::int[])',
        [uniqueItemIds]
      );
      const availableById = new Map(menuRes.rows.map((r) => [r.item_id, r.is_available]));
      for (const itemId of uniqueItemIds) {
        if (!availableById.has(itemId)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `Menu item ${itemId} does not exist.` });
        }
        if (!availableById.get(itemId)) {
          await client.query('ROLLBACK');
          return res.status(400).json({ error: `Menu item ${itemId} is unavailable.` });
        }
      }

      const orderInsert = await client.query(
        "INSERT INTO orders (table_number, status) VALUES ($1, 'queued') RETURNING order_id",
        [tableNumber]
      );
      const orderId = orderInsert.rows[0].order_id;

      for (const item of items) {
        const notes =
          typeof item.specialRequests === 'string' && item.specialRequests.trim().length > 0
            ? item.specialRequests.trim()
            : null;
        await client.query(
          'INSERT INTO order_items (order_id, item_id, quantity, special_requests) VALUES ($1, $2, $3, $4)',
          [orderId, item.itemId, item.quantity, notes]
        );
      }

      createdOrder = await fetchOrderById(client, orderId);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return next(err);
    } finally {
      client.release();
    }

    // ADR-03: Broadcast ONLY after PostgreSQL COMMIT succeeds.
    broadcast({ type: 'ORDER_CREATED', order: createdOrder });
    return res.status(201).json(createdOrder);
  });

  app.patch('/api/orders/:id/status', async (req, res, next) => {
    const orderId = Number(req.params.id);
    const { status: nextStatus } = req.body ?? {};

    if (!isPositiveInt(orderId)) {
      return res.status(400).json({ error: 'Invalid order id.' });
    }
    if (typeof nextStatus !== 'string' || !nextStatus) {
      return res.status(400).json({ error: 'status is required.' });
    }

    const client = await pool.connect();
    let updatedOrder = null;

    try {
      await client.query('BEGIN');

      const existing = await client.query(
        'SELECT status FROM orders WHERE order_id = $1 FOR UPDATE',
        [orderId]
      );
      if (existing.rowCount === 0) {
        await client.query('ROLLBACK');
        return res.status(404).json({ error: `Order ${orderId} not found.` });
      }

      const currentStatus = existing.rows[0].status;
      if (ALLOWED_TRANSITIONS[currentStatus] !== nextStatus) {
        await client.query('ROLLBACK');
        return res.status(400).json({
          error: `Invalid status transition from '${currentStatus}' to '${nextStatus}'.`,
        });
      }

      await client.query('UPDATE orders SET status = $1 WHERE order_id = $2', [
        nextStatus,
        orderId,
      ]);
      updatedOrder = await fetchOrderById(client, orderId);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK').catch(() => {});
      return next(err);
    } finally {
      client.release();
    }

    // ADR-03: Broadcast ONLY after PostgreSQL COMMIT succeeds.
    broadcast({ type: 'ORDER_STATUS_UPDATED', order: updatedOrder });
    return res.status(200).json(updatedOrder);
  });

  app.use((err, _req, res, _next) => {
    console.error('Unhandled server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
