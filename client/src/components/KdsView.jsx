import { useEffect, useState } from 'react';
import { updateOrderStatus } from '../api.js';
import { StatusBadge } from './StatusBadge.jsx';

function formatElapsed(orderTimestamp, nowMs) {
  const diffSeconds = Math.max(
    0,
    Math.floor((nowMs - new Date(orderTimestamp).getTime()) / 1000)
  );
  const mins = Math.floor(diffSeconds / 60);
  const secs = diffSeconds % 60;
  return `${mins}m ${String(secs).padStart(2, '0')}s`;
}

export function KdsView({ orders, onOrderChange }) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  async function handleTransition(orderId, nextStatus) {
    setUpdatingId(orderId);
    setError(null);
    try {
      const updated = await updateOrderStatus(orderId, nextStatus);
      onOrderChange(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  }

  return (
    <section aria-labelledby="kds-heading" className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 id="kds-heading" className="text-2xl font-extrabold text-white">
            Kitchen Display System (KDS)
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Touch-first live ticket queue ordered oldest first.
          </p>
        </div>

        <div className="rounded-lg border border-slate-800 bg-slate-900 px-4 py-2 text-sm font-bold text-slate-200">
          Active Tickets: <span className="tabular-nums text-white">{orders.length}</span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-lg border border-rose-500/60 bg-rose-950/70 px-4 py-3 text-sm font-medium text-rose-200"
        >
          {error}
        </div>
      )}

      {orders.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-800 bg-slate-900/60 p-12 text-center text-base text-slate-400">
          All caught up! Waiting for incoming table orders...
        </div>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {orders.map((order) => {
            const isUpdating = updatingId === order.orderId;
            return (
              <li
                key={order.orderId}
                className="flex flex-col justify-between rounded-xl border border-slate-700 bg-slate-900 p-4 shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-800 pb-3">
                    <div>
                      <div className="text-lg font-extrabold text-white">
                        Order #{order.orderId}
                      </div>
                      <div className="text-sm font-semibold text-sky-300">
                        Table {order.tableNumber}
                      </div>
                    </div>
                    <div className="text-right">
                      <StatusBadge status={order.status} />
                      <div className="mt-1.5 text-xs font-bold tabular-nums text-slate-300">
                        {formatElapsed(order.orderTimestamp, nowMs)}
                      </div>
                    </div>
                  </div>

                  <ul className="mt-3 space-y-2.5">
                    {order.items.map((item) => (
                      <li
                        key={item.orderItemId}
                        className="rounded-lg bg-slate-950/70 px-3 py-2"
                      >
                        <div className="text-base font-bold text-white">
                          <span className="mr-1.5 text-sky-300 tabular-nums">
                            {item.quantity}x
                          </span>
                          {item.name}
                        </div>
                        {item.specialRequests && (
                          <div className="mt-1 rounded border border-amber-400/50 bg-amber-400/15 px-2 py-1 text-xs font-bold text-amber-200">
                            NOTE: {item.specialRequests}
                          </div>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-800">
                  {order.status === 'queued' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleTransition(order.orderId, 'preparing')}
                      className="min-h-[48px] min-w-[48px] w-full rounded-lg bg-sky-400 px-4 py-3 text-base font-extrabold text-slate-950 transition hover:bg-sky-300 disabled:opacity-60"
                    >
                      {isUpdating ? 'Updating...' : 'Start Preparing'}
                    </button>
                  )}

                  {order.status === 'preparing' && (
                    <button
                      type="button"
                      disabled={isUpdating}
                      onClick={() => handleTransition(order.orderId, 'ready')}
                      className="min-h-[48px] min-w-[48px] w-full rounded-lg bg-emerald-400 px-4 py-3 text-base font-extrabold text-slate-950 transition hover:bg-emerald-300 disabled:opacity-60"
                    >
                      {isUpdating ? 'Updating...' : 'Mark Ready'}
                    </button>
                  )}

                  {order.status === 'ready' && (
                    <div className="flex min-h-[48px] items-center justify-center rounded-lg border border-emerald-500/40 bg-emerald-950/50 px-3 py-2 text-sm font-bold uppercase tracking-wider text-emerald-300">
                      Ready for Server Pickup
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
