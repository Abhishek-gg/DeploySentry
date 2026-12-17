import { useNavigate } from 'react-router-dom';
import { Bell, Menu, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';

export default function TopBar({ title, onMenu }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const initials = user?.name?.split(/\s+/).map((part) => part[0]).slice(0, 2).join('').toUpperCase() || 'DS';
  return (
    <header className="sticky top-0 z-20 flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-4 backdrop-blur md:px-8">
      <div className="flex min-w-0 items-center gap-3">
        <button onClick={onMenu} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden" aria-label="Open navigation"><Menu className="h-5 w-5" /></button>
        <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">Workspace / Monitor</p><h1 className="truncate text-lg font-bold text-slate-900">{title}</h1></div>
      </div>
      <div className="flex items-center gap-3">
        <div className="hidden items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-600 sm:flex"><ShieldCheck className="h-4 w-4 text-cyan-700" /> Monitoring workspace</div>
        <button onClick={() => navigate('/incidents')} aria-label="View incidents" className="relative rounded-xl p-2 text-slate-500 hover:bg-slate-100"><Bell className="h-5 w-5" /></button>
        <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-indigo-100 text-xs font-bold text-indigo-700">{initials}</div>
          <div className="hidden max-w-32 sm:block"><p className="truncate text-sm font-semibold text-slate-800">{user?.name}</p><p className="truncate text-xs text-slate-500">{user?.email}</p></div>
        </div>
      </div>
    </header>
  );
}

