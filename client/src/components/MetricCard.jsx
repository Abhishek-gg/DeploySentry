export default function MetricCard({ label, value, detail, icon: Icon, tone = 'cyan' }) {
  const tones = {
    cyan: 'bg-cyan-50 text-cyan-700 ring-cyan-100',
    emerald: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
    rose: 'bg-rose-50 text-rose-700 ring-rose-100',
    indigo: 'bg-indigo-50 text-indigo-700 ring-indigo-100'
  };
  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-panel">
      <div className="flex items-start justify-between"><div><p className="text-sm font-medium text-slate-500">{label}</p><p className="mt-3 text-3xl font-extrabold tracking-tight text-slate-950">{value}</p></div><div className={`grid h-11 w-11 place-items-center rounded-xl ring-1 ${tones[tone]}`}><Icon className="h-5 w-5" /></div></div>
      {detail && <p className="mt-4 text-xs text-slate-500">{detail}</p>}
    </div>
  );
}
