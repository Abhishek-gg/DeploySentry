import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Server, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { apiErrorMessage } from '../lib/api.js';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, InlineNotice, LoadingState } from '../components/States.jsx';

export default function ServicesPage() {
  const queryClient = useQueryClient();
  const [showForm, setShowForm] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [form, setForm] = useState({ name: '', healthUrl: '', checkInterval: 60 });
  const servicesQuery = useQuery({ queryKey: ['services'], queryFn: () => api.get('/services').then(({ data }) => data.services) });
  const services = servicesQuery.data || [];
  const checksQuery = useQuery({
    queryKey: ['serviceCheckOverview', services.map(({ _id }) => _id)],
    enabled: services.length > 0,
    queryFn: async () => {
      const results = await Promise.all(services.map(async (service) => {
        const { data } = await api.get(`/services/${service._id}/checks?limit=1`);
        return [service._id, data.healthChecks[0] || null];
      }));
      return Object.fromEntries(results);
    }
  });
  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/services', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['services'] });
      setNotice('Service added. Health checks will appear after the worker runs.');
      setError('');
      setForm({ name: '', healthUrl: '', checkInterval: 60 });
      setShowForm(false);
    },
    onError: (requestError) => { setError(apiErrorMessage(requestError)); setNotice(''); }
  });
  const deleteMutation = useMutation({
    mutationFn: (id) => api.delete(`/services/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['services'] }); setNotice('Service deleted.'); },
    onError: (requestError) => setError(apiErrorMessage(requestError))
  });

  function submit(event) {
    event.preventDefault();
    setError('');
    createMutation.mutate({ ...form, checkInterval: Number(form.checkInterval) });
  }

  function remove(service) {
    if (window.confirm(`Delete ${service.name}?`)) deleteMutation.mutate(service._id);
  }

  return (
    <>
      <PageHeading eyebrow="Your infrastructure" title="Services" description="Register endpoints, inspect their latest health signals, and manage what DeploySentry monitors." action={<button onClick={() => { setShowForm((open) => !open); setNotice(''); }} className="btn-primary"><Plus className="h-4 w-4" /> Add service</button>} />
      {notice && <div className="mb-5"><InlineNotice>{notice}</InlineNotice></div>}
      {error && <div className="mb-5"><InlineNotice tone="error">{error}</InlineNotice></div>}{checksQuery.error && <div className="mb-5"><ErrorState message={apiErrorMessage(checksQuery.error)} onRetry={() => checksQuery.refetch()} /></div>}
      {showForm && <form onSubmit={submit} className="panel mb-6 p-5 md:p-6"><div className="mb-5"><h3 className="font-bold text-slate-900">Register a service</h3><p className="mt-1 text-xs text-slate-500">The worker will check this URL on the interval you choose.</p></div><div className="grid gap-4 md:grid-cols-3"><label><span className="form-label">Service name</span><input className="form-input" required maxLength={100} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} placeholder="Payments API" /></label><label className="md:col-span-1"><span className="form-label">Health URL</span><input className="form-input" required type="url" value={form.healthUrl} onChange={(event) => setForm({ ...form, healthUrl: event.target.value })} placeholder="https://api.example.com/health" /></label><label><span className="form-label">Check interval (seconds)</span><input className="form-input" required type="number" min="30" step="1" value={form.checkInterval} onChange={(event) => setForm({ ...form, checkInterval: event.target.value })} /></label></div><div className="mt-5 flex justify-end gap-2"><button type="button" onClick={() => setShowForm(false)} className="btn-secondary">Cancel</button><button disabled={createMutation.isPending} className="btn-primary">{createMutation.isPending ? 'Adding…' : 'Save service'}</button></div></form>}
      {servicesQuery.isPending ? <LoadingState label="Loading services…" /> : servicesQuery.error ? <ErrorState message={apiErrorMessage(servicesQuery.error)} onRetry={() => servicesQuery.refetch()} /> : services.length === 0 ? <EmptyState title="No services registered" description="Add your first endpoint to start tracking availability and response times." action={<button onClick={() => setShowForm(true)} className="btn-primary"><Plus className="h-4 w-4" /> Add your first service</button>} /> : <div className="panel overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-slate-900">All services <span className="ml-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{services.length}</span></h3><p className="mt-1 text-xs text-slate-500">Current health is based on each service's latest persisted check.</p></div><Search className="h-4 w-4 text-slate-400" /></div><div className="overflow-x-auto"><table className="w-full min-w-[700px] text-left"><thead><tr className="table-head border-b border-slate-100"><th className="px-5 py-3">Service</th><th className="px-5 py-3">Health</th><th className="px-5 py-3">Interval</th><th className="px-5 py-3">Last response</th><th className="px-5 py-3">Status</th><th className="px-5 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{services.map((service) => { const check = checksQuery.data?.[service._id]; return <tr key={service._id} className="hover:bg-slate-50/70"><td className="px-5 py-4"><Link to={`/services/${service._id}`} className="flex items-center gap-3"><span className="grid h-9 w-9 place-items-center rounded-xl bg-cyan-50 text-cyan-700"><Server className="h-4 w-4" /></span><span><span className="block font-semibold text-slate-900 hover:text-cyan-800">{service.name}</span><span className="mt-1 block max-w-[260px] truncate text-xs text-slate-400">{service.healthUrl}</span></span></Link></td><td className="px-5 py-4">{checksQuery.isPending ? <span className="text-xs text-slate-400">Loading…</span> : <StatusBadge status={check?.status || 'UNKNOWN'} />}</td><td className="px-5 py-4 text-sm text-slate-600">Every {service.checkInterval}s</td><td className="px-5 py-4 text-sm text-slate-600">{check ? `${check.responseTime} ms` : '—'}</td><td className="px-5 py-4"><StatusBadge status={service.isActive ? 'ACTIVE' : 'PAUSED'} /></td><td className="px-5 py-4 text-right"><button onClick={() => remove(service)} disabled={deleteMutation.isPending} aria-label={`Delete ${service.name}`} className="rounded-lg p-2 text-slate-400 hover:bg-rose-50 hover:text-rose-700"><Trash2 className="h-4 w-4" /></button></td></tr>; })}</tbody></table></div></div>}
    </>
  );
}

