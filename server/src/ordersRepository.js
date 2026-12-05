/**
 * Map flat joined order+item SQL rows into structured order DTOs.
 */
export function mapOrderRows(rows) {
  const ordersById = new Map();

  for (const row of rows) {
    let order = ordersById.get(row.order_id);
    if (!order) {
      order = {
        orderId: row.order_id,
        tableNumber: row.table_number,
        orderTimestamp:
          row.order_timestamp instanceof Date
            ? row.order_timestamp.toISOString()
            : new Date(row.order_timestamp).toISOString(),
        status: row.status,
        items: [],
      };
      ordersById.set(row.order_id, order);
    }

    if (row.order_item_id != null) {
      order.items.push({
        orderItemId: row.order_item_id,
        itemId: row.item_id,
        name: row.item_name,
        price: Number(row.item_price),
        quantity: row.quantity,
        specialRequests: row.special_requests || '',
      });
    }
  }

  return Array.from(ordersById.values());
}

const ORDER_SELECT_SQL = `
  SELECT
    o.order_id,
    o.table_number,
    o.order_timestamp,
    o.status,
    oi.order_item_id,
    oi.item_id,
    mi.name AS item_name,
    mi.price AS item_price,
    oi.quantity,
    oi.special_requests
  FROM orders o
  LEFT JOIN order_items oi ON oi.order_id = o.order_id
  LEFT JOIN menu_items mi ON mi.item_id = oi.item_id
`;

/**
 * Fetch all active orders (status != 'served') ordered oldest first.
 */
export async function fetchActiveOrders(db) {
  const result = await db.query(
    `${ORDER_SELECT_SQL}
     WHERE o.status != 'served'
     ORDER BY o.order_timestamp ASC, o.order_id ASC, oi.order_item_id ASC`
  );
  return mapOrderRows(result.rows);
}

/**
 * Fetch a single order with its joined items by order_id.
 */
export async function fetchOrderById(db, orderId) {
  const result = await db.query(
    `${ORDER_SELECT_SQL}
     WHERE o.order_id = $1
     ORDER BY oi.order_item_id ASC`,
    [orderId]
  );
  const orders = mapOrderRows(result.rows);
  return orders[0] ?? null;
}
