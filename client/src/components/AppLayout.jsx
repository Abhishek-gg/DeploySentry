import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { Activity, AlertTriangle, ArrowUpRight, Boxes, LayoutDashboard, LogOut, Rocket, Server, X } from 'lucide-react';
import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import TopBar from './TopBar.jsx';

const navigation = [
  { to: '/', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: '/services', label: 'Services', icon: Server },
  { to: '/incidents', label: 'Incidents', icon: AlertTriangle },
  { to: '/deployments', label: 'Deployments', icon: Rocket }
];
const titles = {
  '/': 'Overview',
  '/services': 'Services',
  '/incidents': 'Incidents',
  '/deployments': 'Deployments'
};

function SidebarContents({ onNavigate }) {
  const { logout, user } = useAuth();
  return (
    <>
      <div className="flex h-[76px] items-center gap-3 border-b border-white/10 px-6">
        <div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400 text-slate-950 shadow-lg shadow-cyan-500/20"><Activity className="h-5 w-5" /></div>
        <div><p className="text-[17px] font-extrabold tracking-tight text-white">Deploy<span className="text-cyan-300">Sentry</span></p><p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-500">Incident intelligence</p></div>
      </div>
      <div className="px-4 pt-8">
        <p className="px-3 pb-3 text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">Workspace</p>
        <nav className="space-y-1" aria-label="Main navigation">
          {navigation.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} onClick={onNavigate} className={({ isActive }) => `group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${isActive ? 'bg-white/10 text-white shadow-inner' : 'text-slate-400 hover:bg-white/5 hover:text-white'}`}>
              {({ isActive }) => <><Icon className={`h-[18px] w-[18px] ${isActive ? 'text-cyan-300' : 'text-slate-500 group-hover:text-slate-300'}`} /><span>{label}</span>{isActive && <span className="ml-auto h-1.5 w-1.5 rounded-full bg-cyan-300" />}</>}
            </NavLink>
          ))}
        </nav>
      </div>
      <div className="mx-4 mt-8 rounded-2xl border border-white/10 bg-white/[0.04] p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200"><Boxes className="h-4 w-4 text-cyan-300" /> Monitoring toolkit</div>
        <p className="mt-2 text-xs leading-5 text-slate-500">Health checks, incident context, and deployment history in one workspace.</p>
      </div>
      <div className="mt-auto border-t border-white/10 p-4">
        <div className="mb-3 flex items-center gap-3 px-2"><div className="grid h-9 w-9 place-items-center rounded-xl bg-slate-700 text-xs font-bold text-white">{user?.name?.[0]?.toUpperCase() || 'D'}</div><div className="min-w-0"><p className="truncate text-sm font-semibold text-white">{user?.name}</p><p className="truncate text-xs text-slate-500">{user?.email}</p></div></div>
        <button onClick={logout} className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-semibold text-slate-400 hover:bg-white/5 hover:text-white"><LogOut className="h-4 w-4" /> Sign out</button>
      </div>
    </>
  );
}

export default function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const title = location.pathname.startsWith('/services/') ? 'Service details'
    : location.pathname.startsWith('/incidents/') ? 'Incident details'
      : titles[location.pathname] || 'DeploySentry';
  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-[260px] flex-col bg-[#0b1220] lg:flex"><SidebarContents /></aside>
      {menuOpen && <div className="fixed inset-0 z-40 lg:hidden"><button className="absolute inset-0 bg-slate-950/60" onClick={() => setMenuOpen(false)} aria-label="Close navigation overlay" /><aside className="absolute inset-y-0 left-0 flex w-[280px] flex-col bg-[#0b1220] shadow-2xl"><button onClick={() => setMenuOpen(false)} aria-label="Close navigation" className="absolute right-3 top-5 z-10 rounded-lg p-2 text-slate-400 hover:bg-white/10"><X className="h-5 w-5" /></button><SidebarContents onNavigate={() => setMenuOpen(false)} /></aside></div>}
      <div className="min-w-0 flex-1 lg:ml-[260px]">
        <TopBar title={title} onMenu={() => setMenuOpen(true)} />
        <main className="mx-auto max-w-[1500px] px-4 py-6 md:px-8 md:py-8"><Outlet /></main>
        <footer className="px-4 pb-6 text-center text-xs text-slate-400 md:px-8">DeploySentry · deployment intelligence for teams <ArrowUpRight className="mb-0.5 inline h-3 w-3" /></footer>
      </div>
    </div>
  );
}

