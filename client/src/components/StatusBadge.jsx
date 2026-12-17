const variants = {
  UP: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  SUCCESS: 'bg-emerald-50 text-emerald-700 ring-emerald-600/15',
  OPEN: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  DOWN: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  FAILED: 'bg-rose-50 text-rose-700 ring-rose-600/15',
  RESOLVED: 'bg-slate-100 text-slate-600 ring-slate-500/15',
  STAGING: 'bg-amber-50 text-amber-700 ring-amber-600/15',
  PRODUCTION: 'bg-indigo-50 text-indigo-700 ring-indigo-600/15',
  DEVELOPMENT: 'bg-cyan-50 text-cyan-700 ring-cyan-600/15'
};

export function statusVariant(status) {
  return variants[String(status || '').toUpperCase()] || 'bg-slate-100 text-slate-600 ring-slate-500/15';
}

export default function StatusBadge({ status, children }) {
  const label = children ?? status ?? 'UNKNOWN';
  return <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${statusVariant(status || label)}`}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" />{label}</span>;
}
