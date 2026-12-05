import { useEffect, useMemo, useState } from 'react';
import { createOrder, fetchMenu, fetchTables, updateOrderStatus } from '../api.js';
import { StatusBadge } from './StatusBadge.jsx';

export function PosView({ orders, onOrderChange }) {
  const [tables, setTables] = useState([]);
  const [menu, setMenu] = useState([]);
  const [selectedTable, setSelectedTable] = useState(null);
  const [draftItems, setDraftItems] = useState({});
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [servingId, setServingId] = useState(null);
  const [error, setError] = useState(null);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    let cancelled = false;
    async function loadInitial() {
      try {
        const [tableList, menuList] = await Promise.all([fetchTables(), fetchMenu()]);
        if (cancelled) return;
        setTables(tableList);
        setMenu(menuList);
        const firstOccupied = tableList.find((t) => t.status === 'occupied');
        if (firstOccupied) {
          setSelectedTable(firstOccupied.tableNumber);
        }
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const occupiedTables = useMemo(
    () => tables.filter((t) => t.status === 'occupied'),
    [tables]
  );

  const draftList = useMemo(
    () =>
      Object.values(draftItems).filter((entry) => entry.quantity > 0),
    [draftItems]
  );

  const draftTotal = useMemo(
    () =>
      draftList.reduce((sum, entry) => sum + entry.item.price * entry.quantity, 0),
    [draftList]
  );

  function adjustQuantity(item, delta) {
    setFeedback(null);
    setError(null);
    setDraftItems((prev) => {
      const current = prev[item.itemId] || {
        item,
        quantity: 0,
        specialRequests: '',
      };
      const nextQty = Math.max(0, current.quantity + delta);
      if (nextQty === 0) {
        const { [item.itemId]: _removed, ...rest } = prev;
        return rest;
      }
      return {
        ...prev,
        [item.itemId]: { ...current, quantity: nextQty },
      };
    });
  }

  function updateNotes(itemId, specialRequests) {
    setDraftItems((prev) => {
      const current = prev[itemId];
      if (!current) return prev;
      return {
        ...prev,
        [itemId]: { ...current, specialRequests },
      };
    });
  }

  async function handleSubmitOrder(e) {
    e.preventDefault();
    if (!selectedTable) {
      setError('Select an occupied table first.');
      return;
    }
    if (draftList.length === 0) {
      setError('Add at least one menu item to the order.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setFeedback(null);

    try {
      const created = await createOrder({
        tableNumber: selectedTable,
        items: draftList.map((entry) => ({
          itemId: entry.item.itemId,
          quantity: entry.quantity,
          specialRequests: entry.specialRequests,
        })),
      });
      onOrderChange(created);
      setDraftItems({});
      setFeedback(`Order #${created.orderId} sent to kitchen for Table ${created.tableNumber}.`);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleMarkServed(orderId) {
    setServingId(orderId);
    setError(null);
    try {
      const updated = await updateOrderStatus(orderId, 'served');
      onOrderChange(updated);
    } catch (err) {
      setError(err.message);
    } finally {
      setServingId(null);
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-slate-800 bg-slate-900 p-8 text-center text-slate-300">
        Loading POS tables and menu...
      </div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-12">
      <section className="space-y-6 lg:col-span-7" aria-labelledby="pos-order-entry-heading">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
          <h1 id="pos-order-entry-heading" className="text-xl font-bold text-white">
            Server POS — New Table Order
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Select an occupied table, add menu items with optional prep notes, and send to the kitchen.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-rose-500/60 bg-rose-950/70 px-4 py-3 text-sm font-medium text-rose-200"
            >
              {error}
            </div>
          )}

          {feedback && (
            <div
              role="status"
              className="mt-4 rounded-lg border border-emerald-500/60 bg-emerald-950/70 px-4 py-3 text-sm font-medium text-emerald-200"
            >
              {feedback}
            </div>
          )}

          <div className="mt-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              1. Occupied Tables
            </h2>
            <div className="mt-2.5 flex flex-wrap gap-2.5">
              {occupiedTables.map((table) => {
                const isSelected = selectedTable === table.tableNumber;
                return (
                  <button
                    key={table.tableNumber}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setSelectedTable(table.tableNumber);
                      setError(null);
                    }}
                    className={`min-h-[48px] min-w-[48px] rounded-lg border px-4 py-2 text-left transition ${
                      isSelected
                        ? 'border-sky-400 bg-sky-500/20 text-white shadow-sm'
                        : 'border-slate-700 bg-slate-800/80 text-slate-200 hover:border-slate-500'
                    }`}
                  >
                    <div className="text-sm font-bold">Table {table.tableNumber}</div>
                    <div className="text-xs text-slate-400">Seats {table.capacity}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-6">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              2. Available Menu Items
            </h2>
            <ul className="mt-2.5 space-y-3">
              {menu.map((item) => {
                const draftEntry = draftItems[item.itemId];
                const qty = draftEntry?.quantity || 0;
                const noteId = `note-${item.itemId}`;

                return (
                  <li
                    key={item.itemId}
                    className="rounded-lg border border-slate-800 bg-slate-950/60 p-3.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <div className="font-semibold text-white">{item.name}</div>
                        <div className="text-sm text-slate-400">${item.price.toFixed(2)}</div>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          aria-label={`Decrease quantity of ${item.name}`}
                          disabled={qty === 0}
                          onClick={() => adjustQuantity(item, -1)}
                          className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-700 bg-slate-800 px-3 text-lg font-bold text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          -
                        </button>
                        <span
                          className="w-8 text-center text-base font-bold tabular-nums text-white"
                          aria-label={`${item.name} quantity`}
                        >
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Increase quantity of ${item.name}`}
                          onClick={() => adjustQuantity(item, 1)}
                          className="min-h-[44px] min-w-[44px] rounded-lg border border-sky-500/60 bg-sky-600 px-3 text-lg font-bold text-white transition hover:bg-sky-500"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {qty > 0 && (
                      <div className="mt-3">
                        <label
                          htmlFor={noteId}
                          className="block text-xs font-medium text-slate-300"
                        >
                          Preparation notes (optional)
                        </label>
                        <input
                          id={noteId}
                          type="text"
                          value={draftEntry.specialRequests}
                          onChange={(e) => updateNotes(item.itemId, e.target.value)}
                          placeholder="e.g. No onions, sauce on side"
                          className="mt-1 w-full rounded-md border border-slate-700 bg-slate-900 px-3 py-2 text-sm text-white placeholder:text-slate-500"
                        />
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>

          <form onSubmit={handleSubmitOrder} className="mt-6 border-t border-slate-800 pt-5">
            <h2 className="text-sm font-semibold uppercase tracking-wider text-slate-300">
              3. Draft Order Summary
            </h2>

            {draftList.length === 0 ? (
              <p className="mt-2 text-sm text-slate-400">
                No items added yet. Use + to build an order.
              </p>
            ) : (
              <ul className="mt-3 space-y-2 text-sm">
                {draftList.map((entry) => (
                  <li
                    key={entry.item.itemId}
                    className="flex items-start justify-between gap-2 rounded-md bg-slate-800/60 px-3 py-2"
                  >
                    <div>
                      <span className="font-semibold text-white">
                        {entry.quantity}x {entry.item.name}
                      </span>
                      {entry.specialRequests.trim() && (
                        <div className="text-xs font-medium text-amber-300">
                          Note: {entry.specialRequests.trim()}
                        </div>
                      )}
                    </div>
                    <span className="font-semibold tabular-nums text-slate-200">
                      ${(entry.item.price * entry.quantity).toFixed(2)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-4">
              <div className="text-base font-bold text-white">
                Total: <span className="tabular-nums">${draftTotal.toFixed(2)}</span>
              </div>
              <button
                type="submit"
                disabled={submitting || draftList.length === 0 || !selectedTable}
                className="min-h-[48px] rounded-lg bg-emerald-500 px-6 py-3 text-base font-bold text-slate-950 transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
              >
                {submitting ? 'Submitting...' : 'Submit Order to Kitchen'}
              </button>
            </div>
          </form>
        </div>
      </section>

      <section className="lg:col-span-5" aria-labelledby="active-table-orders-heading">
        <div className="rounded-xl border border-slate-800 bg-slate-900 p-5 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <h2 id="active-table-orders-heading" className="text-lg font-bold text-white">
              Active Table Orders
            </h2>
            <span className="rounded-full bg-slate-800 px-2.5 py-1 text-xs font-bold tabular-nums text-slate-300">
              {orders.length} active
            </span>
          </div>

          {orders.length === 0 ? (
            <p className="mt-4 rounded-lg border border-dashed border-slate-800 p-6 text-center text-sm text-slate-400">
              No active orders in the kitchen queue.
            </p>
          ) : (
            <ul className="mt-4 space-y-3">
              {orders.map((order) => (
                <li
                  key={order.orderId}
                  className="rounded-lg border border-slate-800 bg-slate-950/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="text-base font-extrabold text-white">
                        Order #{order.orderId}
                      </span>
                      <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-200">
                        Table {order.tableNumber}
                      </span>
                    </div>
                    <StatusBadge status={order.status} />
                  </div>

                  <ul className="mt-3 space-y-1.5 text-sm text-slate-200">
                    {order.items.map((item) => (
                      <li key={item.orderItemId}>
                        <span className="font-bold text-white">{item.quantity}x</span>{' '}
                        {item.name}
                        {item.specialRequests && (
                          <span className="ml-2 rounded bg-amber-500/20 px-1.5 py-0.5 text-xs font-medium text-amber-300">
                            {item.specialRequests}
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>

                  {order.status === 'ready' && (
                    <div className="mt-4">
                      <button
                        type="button"
                        disabled={servingId === order.orderId}
                        onClick={() => handleMarkServed(order.orderId)}
                        className="min-h-[48px] w-full rounded-lg bg-emerald-500 px-4 py-2.5 text-sm font-extrabold uppercase tracking-wide text-slate-950 transition hover:bg-emerald-400 disabled:opacity-60"
                      >
                        {servingId === order.orderId ? 'Marking Served...' : 'Mark Served'}
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
