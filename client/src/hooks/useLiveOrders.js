import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchActiveOrders, getWebSocketUrl } from '../api.js';

function upsertOrder(orders, incoming) {
  if (incoming.status === 'served') {
    return orders.filter((o) => o.orderId !== incoming.orderId);
  }
  const exists = orders.some((o) => o.orderId === incoming.orderId);
  const next = exists
    ? orders.map((o) => (o.orderId === incoming.orderId ? incoming : o))
    : [...orders, incoming];

  return next.sort(
    (a, b) =>
      new Date(a.orderTimestamp).getTime() - new Date(b.orderTimestamp).getTime() ||
      a.orderId - b.orderId
  );
}

/**
 * ADR-02: WebSocket push updates paired with REST catch-up on connect/reconnect.
 */
export function useLiveOrders() {
  const [orders, setOrders] = useState([]);
  const [wsState, setWsState] = useState('connecting');
  const [error, setError] = useState(null);
  const [announcement, setAnnouncement] = useState('');

  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef(null);
  const unmountedRef = useRef(false);

  const syncActiveOrders = useCallback(async () => {
    try {
      const active = await fetchActiveOrders();
      if (!unmountedRef.current) {
        setOrders(active);
        setError(null);
      }
    } catch (err) {
      if (!unmountedRef.current) {
        setError(err.message);
      }
    }
  }, []);

  useEffect(() => {
    unmountedRef.current = false;
    let socket = null;

    function connect() {
      if (unmountedRef.current) return;
      setWsState(reconnectAttemptRef.current === 0 ? 'connecting' : 'reconnecting');

      socket = new WebSocket(getWebSocketUrl());

      socket.addEventListener('open', () => {
        if (unmountedRef.current) return;
        reconnectAttemptRef.current = 0;
        setWsState('connected');
        // ADR-02: Always recover missed updates via REST on connect/reconnect.
        syncActiveOrders();
      });

      socket.addEventListener('message', (event) => {
        if (unmountedRef.current) return;
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'ORDER_CREATED' && payload.order) {
            setOrders((prev) => upsertOrder(prev, payload.order));
            setAnnouncement(
              `Order #${payload.order.orderId} for Table ${payload.order.tableNumber} queued.`
            );
          } else if (payload.type === 'ORDER_STATUS_UPDATED' && payload.order) {
            setOrders((prev) => upsertOrder(prev, payload.order));
            setAnnouncement(
              `Order #${payload.order.orderId} is now ${payload.order.status}.`
            );
          }
        } catch {
          // Ignore malformed frames
        }
      });

      socket.addEventListener('close', () => {
        if (unmountedRef.current) return;
        setWsState('reconnecting');
        const delayMs = Math.min(1000 * 2 ** reconnectAttemptRef.current, 5000);
        reconnectAttemptRef.current += 1;
        reconnectTimerRef.current = window.setTimeout(connect, delayMs);
      });

      socket.addEventListener('error', () => {
        socket?.close();
      });
    }

    syncActiveOrders();
    connect();

    return () => {
      unmountedRef.current = true;
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
      }
      socket?.close();
    };
  }, [syncActiveOrders]);

  return {
    orders,
    wsState,
    error,
    announcement,
    syncActiveOrders,
    applyOrderUpdate: useCallback((order) => {
      setOrders((prev) => upsertOrder(prev, order));
    }, []),
  };
}
