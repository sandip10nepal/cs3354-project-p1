import { useEffect, useState } from 'react';
import { KdsView } from './components/KdsView.jsx';
import { PosView } from './components/PosView.jsx';
import { useLiveOrders } from './hooks/useLiveOrders.js';

function normalizeRoute(pathname) {
  return pathname === '/kds' ? '/kds' : '/pos';
}

const WS_PILL = {
  connected: {
    dot: 'bg-emerald-400',
    box: 'border-emerald-500/40 bg-emerald-950/60 text-emerald-200',
    label: 'WS Live',
  },
  connecting: {
    dot: 'bg-amber-400 animate-pulse',
    box: 'border-amber-500/40 bg-amber-950/60 text-amber-200',
    label: 'Connecting...',
  },
  reconnecting: {
    dot: 'bg-rose-400 animate-pulse',
    box: 'border-rose-500/40 bg-rose-950/60 text-rose-200',
    label: 'Reconnecting...',
  },
};

export function App() {
  const [route, setRoute] = useState(() => normalizeRoute(window.location.pathname));
  const { orders, wsState, error, announcement, applyOrderUpdate } = useLiveOrders();

  useEffect(() => {
    if (window.location.pathname === '/') {
      window.history.replaceState(null, '', '/pos');
    }
    const handlePopState = () => {
      setRoute(normalizeRoute(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    document.title =
      route === '/kds'
        ? 'Kitchen Display | Toulene'
        : 'Server POS | Toulene';
  }, [route]);

  function navigate(target) {
    const next = normalizeRoute(target);
    if (next !== route) {
      window.history.pushState(null, '', next);
      setRoute(next);
    }
  }

  const pill = WS_PILL[wsState] || WS_PILL.connecting;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="border-b border-slate-800 bg-slate-900/90 backdrop-blur">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-6">
            <span className="text-lg font-black tracking-tight text-white">
              TOULENE
            </span>

            <nav aria-label="Primary" className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-current={route === '/pos' ? 'page' : undefined}
                onClick={() => navigate('/pos')}
                className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-bold transition ${
                  route === '/pos'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Server POS
              </button>
              <button
                type="button"
                aria-current={route === '/kds' ? 'page' : undefined}
                onClick={() => navigate('/kds')}
                className={`min-h-[44px] rounded-lg px-4 py-2 text-sm font-bold transition ${
                  route === '/kds'
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
                }`}
              >
                Kitchen Display
              </button>
            </nav>
          </div>

          <div
            className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-bold ${pill.box}`}
            aria-label={`WebSocket status: ${pill.label}`}
          >
            <span className={`h-2.5 w-2.5 rounded-full ${pill.dot}`} aria-hidden="true" />
            <span>{pill.label}</span>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
        <div className="sr-only" aria-live="polite">
          {announcement}
        </div>

        {error && (
          <div
            role="alert"
            className="mb-4 rounded-lg border border-rose-500/60 bg-rose-950/70 px-4 py-3 text-sm font-medium text-rose-200"
          >
            Sync error: {error}
          </div>
        )}

        {route === '/kds' ? (
          <KdsView orders={orders} onOrderChange={applyOrderUpdate} />
        ) : (
          <PosView orders={orders} onOrderChange={applyOrderUpdate} />
        )}
      </main>
    </div>
  );
}

export default App;
