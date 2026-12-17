import { CheckCircle2, LoaderCircle } from 'lucide-react';

export default function SubmitButton({ children, busy, disabled, className = '' }) {
  return <button type="submit" disabled={disabled || busy} className={`inline-flex items-center justify-center gap-2 rounded-xl bg-slate-950 px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-slate-900/10 transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60 ${className}`}>
    {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <CheckCircle2 className="h-4 w-4" />}{children}
  </button>;
}
