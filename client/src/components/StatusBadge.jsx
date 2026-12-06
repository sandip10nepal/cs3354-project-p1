const STATUS_STYLES = {
  queued: 'bg-amber-400 text-slate-950 border-amber-300',
  preparing: 'bg-sky-400 text-slate-950 border-sky-300',
  ready: 'bg-emerald-400 text-slate-950 border-emerald-300',
  served: 'bg-slate-600 text-slate-100 border-slate-500',
};

const STATUS_LABELS = {
  queued: 'Queued',
  preparing: 'Preparing',
  ready: 'Ready',
  served: 'Served',
};

export function StatusBadge({ status }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.queued;
  const label = STATUS_LABELS[status] || status;

  return (
    <span
      className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-extrabold uppercase tracking-wider ${style}`}
    >
      {label}
    </span>
  );
}
