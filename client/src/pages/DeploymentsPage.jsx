import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { GitCommitHorizontal, Plus, Rocket } from 'lucide-react';
import api, { apiErrorMessage } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, InlineNotice, LoadingState } from '../components/States.jsx';

const initialForm = { serviceId: '', version: '', environment: 'production', status: 'SUCCESS', commitHash: '' };

export default function DeploymentsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState(initialForm);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const servicesQuery = useQuery({ queryKey: ['services'], queryFn: () => api.get('/services').then(({ data }) => data.services) });
  const deploymentsQuery = useQuery({ queryKey: ['deployments'], queryFn: () => api.get('/deployments').then(({ data }) => data.deployments) });
  const services = servicesQuery.data || [];
  const servicesById = Object.fromEntries(services.map((service) => [service._id, service.name]));
  const deployments = deploymentsQuery.data || [];
  const createMutation = useMutation({
    mutationFn: (payload) => api.post('/deployments', payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['deployments'] });
      setForm(initialForm);
      setNotice('Deployment recorded successfully.');
      setError('');
    },
    onError: (requestError) => { setError(apiErrorMessage(requestError)); setNotice(''); }
  });

  function submit(event) {
    event.preventDefault();
    setError('');
    const payload = { ...form };
    if (!payload.commitHash.trim()) delete payload.commitHash;
    createMutation.mutate(payload);
  }

  return (
    <>
      <PageHeading eyebrow="Release history" title="Deployments" description="Record and review releases across environments. Deployments near an incident are shown as temporal context, not as confirmed causes." />
      {notice && <div className="mb-5"><InlineNotice>{notice}</InlineNotice></div>}{error && <div className="mb-5"><InlineNotice tone="error">{error}</InlineNotice></div>}
      <div className="grid gap-6 xl:grid-cols-[0.8fr_1.4fr]">
        <form onSubmit={submit} className="panel h-fit p-5 md:p-6"><div className="mb-5 flex items-start gap-3"><div className="grid h-10 w-10 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Rocket className="h-5 w-5" /></div><div><h3 className="font-bold text-slate-900">Record a deployment</h3><p className="mt-1 text-xs text-slate-500">Add a release record for an owned service.</p></div></div>
          {servicesQuery.isPending ? <LoadingState label="Loading services…" /> : servicesQuery.error ? <ErrorState message={apiErrorMessage(servicesQuery.error)} onRetry={() => servicesQuery.refetch()} /> : services.length === 0 ? <EmptyState title="Add a service first" description="Deployment records are attached to a service in your workspace." /> : <div className="space-y-4">
            <label><span className="form-label">Service</span><select required className="form-input" value={form.serviceId} onChange={(event) => setForm({ ...form, serviceId: event.target.value })}><option value="">Select a service</option>{services.map((service) => <option key={service._id} value={service._id}>{service.name}</option>)}</select></label>
            <label><span className="form-label">Version</span><input required maxLength={100} className="form-input" value={form.version} onChange={(event) => setForm({ ...form, version: event.target.value })} placeholder="v2.4.1" /></label>
            <div className="grid grid-cols-2 gap-3"><label><span className="form-label">Environment</span><select className="form-input" value={form.environment} onChange={(event) => setForm({ ...form, environment: event.target.value })}><option value="development">Development</option><option value="staging">Staging</option><option value="production">Production</option></select></label><label><span className="form-label">Status</span><select className="form-input" value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}><option value="SUCCESS">Success</option><option value="FAILED">Failed</option></select></label></div>
            <label><span className="form-label">Commit hash <span className="font-medium text-slate-400">(optional)</span></span><span className="relative block"><GitCommitHorizontal className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input maxLength={128} className="form-input pl-10" value={form.commitHash} onChange={(event) => setForm({ ...form, commitHash: event.target.value })} placeholder="a1b2c3d" /></span></label>
            <button disabled={createMutation.isPending} className="btn-primary w-full"><Plus className="h-4 w-4" />{createMutation.isPending ? 'Saving deployment…' : 'Save deployment'}</button>
          </div>}
        </form>
        <section className="panel overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-slate-900">Deployment history</h3><p className="mt-1 text-xs text-slate-500">Newest recorded deployments first</p></div><span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">{deployments.length} total</span></div>{deploymentsQuery.isPending ? <div className="p-5"><LoadingState label="Loading deployments…" /></div> : deploymentsQuery.error ? <div className="p-5"><ErrorState message={apiErrorMessage(deploymentsQuery.error)} onRetry={() => deploymentsQuery.refetch()} /></div> : deployments.length === 0 ? <div className="p-5"><EmptyState title="No deployment history" description="The first release you record will appear here." /></div> : <div className="divide-y divide-slate-100">{deployments.map((deployment) => <article key={deployment._id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Rocket className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h4 className="font-bold text-slate-900">{deployment.version}</h4><StatusBadge status={deployment.status} /><StatusBadge status={deployment.environment.toUpperCase()}>{deployment.environment}</StatusBadge></div><p className="mt-1 truncate text-xs text-slate-500">{servicesById[deployment.serviceId] || 'Service'}{deployment.commitHash ? ` · ${deployment.commitHash}` : ''}</p></div><time className="shrink-0 text-xs text-slate-500">{formatDate(deployment.deployedAt)}</time></article>)}</div>}</section>
      </div>
    </>
  );
}
