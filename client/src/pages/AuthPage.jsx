import { useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { Activity, ArrowRight, Eye, EyeOff, LockKeyhole, Mail, UserRound } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { apiErrorMessage } from '../lib/api.js';

export default function AuthPage({ mode = 'login' }) {
  const registering = mode === 'register';
  const { user, ready, login, register } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  if (ready && user) return <Navigate to="/" replace />;

  function change(event) {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }));
  }

  async function submit(event) {
    event.preventDefault();
    setError('');
    setBusy(true);
    try {
      await (registering ? register(form) : login({ email: form.email, password: form.password }));
      navigate(location.state?.from?.pathname || '/', { replace: true });
    } catch (requestError) {
      setError(apiErrorMessage(requestError));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-screen bg-[#0b1220] lg:grid-cols-[1.05fr_0.95fr]">
      <section className="relative hidden overflow-hidden px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
        <div className="absolute -left-24 top-1/4 h-96 w-96 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="absolute bottom-0 right-0 h-[32rem] w-[32rem] rounded-full bg-indigo-500/10 blur-3xl" />
        <div className="relative flex items-center gap-3"><div className="grid h-11 w-11 place-items-center rounded-xl bg-cyan-400 text-slate-950"><Activity className="h-6 w-6" /></div><span className="text-xl font-extrabold tracking-tight">Deploy<span className="text-cyan-300">Sentry</span></span></div>
        <div className="relative max-w-xl pb-10">
          <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/20 bg-cyan-300/10 px-3 py-1.5 text-xs font-semibold text-cyan-200"><span className="h-2 w-2 animate-pulse rounded-full bg-cyan-300" /> Operations at a glance</div>
          <h1 className="text-5xl font-extrabold leading-[1.08] tracking-tight xl:text-6xl">Know when your<br />deployments go<br /><span className="text-cyan-300">off course.</span></h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-slate-400">Monitor service health, follow incidents, and understand what changed before an outage.</p>
          <div className="mt-10 grid max-w-lg grid-cols-3 gap-3">
            {[['01', 'Live health'], ['02', 'Incident signals'], ['03', 'Deploy context']].map(([number, label]) => <div key={label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4"><p className="text-xs font-bold text-cyan-300">{number}</p><p className="mt-3 text-xs font-semibold text-slate-300">{label}</p></div>)}
          </div>
        </div>
        <p className="relative text-xs text-slate-600">DeploySentry · deployment monitoring & incident intelligence</p>
      </section>

      <section className="flex min-h-screen items-start justify-center bg-slate-50 px-5 py-8 sm:items-center sm:px-10 sm:py-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-9 flex items-center gap-3 lg:hidden"><div className="grid h-10 w-10 place-items-center rounded-xl bg-cyan-400 text-slate-950"><Activity className="h-5 w-5" /></div><span className="text-lg font-extrabold text-slate-950">Deploy<span className="text-cyan-700">Sentry</span></span></div>
          <div className="mb-6 sm:mb-8"><p className="text-xs font-bold uppercase tracking-[0.16em] text-cyan-700">{registering ? 'Create workspace access' : 'Welcome back'}</p><h2 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950">{registering ? 'Create your account' : 'Sign in to DeploySentry'}</h2><p className="mt-2 text-sm leading-6 text-slate-500">{registering ? 'Start monitoring service health and deployments.' : 'Your services and incident activity are waiting.'}</p></div>
          {error && <div role="alert" className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-5 text-rose-800">{error}</div>}
          <form onSubmit={submit} className="space-y-4">
            {registering && <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">Full name</span><span className="relative block"><UserRound className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input autoComplete="name" required maxLength={100} name="name" value={form.name} onChange={change} placeholder="Alex Morgan" className="form-input pl-10" /></span></label>}
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">Email address</span><span className="relative block"><Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="email" autoComplete="email" required name="email" value={form.email} onChange={change} placeholder="you@company.com" className="form-input pl-10" /></span></label>
            <label className="block"><span className="mb-1.5 block text-xs font-bold text-slate-700">Password</span><span className="relative block"><LockKeyhole className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type={showPassword ? 'text' : 'password'} autoComplete={registering ? 'new-password' : 'current-password'} minLength={registering ? 8 : 1} required name="password" value={form.password} onChange={change} placeholder={registering ? 'At least 8 characters' : 'Enter your password'} className="form-input px-10" /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700">{showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></span></label>
            <button disabled={busy} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-800 disabled:opacity-60">{busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'} {!busy && <ArrowRight className="h-4 w-4" />}</button>
          </form>
          <p className="mt-7 text-center text-sm text-slate-500">{registering ? 'Already have an account?' : 'New to DeploySentry?'}{' '}<Link className="font-bold text-cyan-800 hover:text-cyan-950" to={registering ? '/login' : '/register'}>{registering ? 'Sign in' : 'Create an account'}</Link></p>
          <p className="mt-12 text-center text-[11px] leading-5 text-slate-400">By continuing, you agree to use this workspace for authorized service monitoring.</p>
        </div>
      </section>
    </div>
  );
}

