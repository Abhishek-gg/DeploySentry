import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Activity, ArrowLeft, Clock3, ExternalLink, Play, Trash2 } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api, { apiErrorMessage } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, InlineNotice, LoadingState } from '../components/States.jsx';

export default function ServiceDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const serviceQuery = useQuery({ queryKey: ['service', id], queryFn: () => api.get(`/services/${id}`).then(({ data }) => data.service) });
  const checksQuery = useQuery({ queryKey: ['serviceChecks', id, 50], queryFn: () => api.get(`/services/${id}/checks?limit=50`).then(({ data }) => data.healthChecks) });
  const incidentsQuery = useQuery({ queryKey: ['serviceIncidents', id], queryFn: () => api.get(`/services/${id}/incidents`).then(({ data }) => data.incidents) });
  const deploymentsQuery = useQuery({ queryKey: ['serviceDeployments', id], queryFn: () => api.get(`/services/${id}/deployments`).then(({ data }) => data.deployments) });
  const service = serviceQuery.data;
  const checks = checksQuery.data || [];
  const latest = checks[0];
  const runCheck = useMutation({
    mutationFn: () => api.post(`/services/${id}/check`),
    onSuccess: () => {
      setNotice('Health check completed and saved to history.');
      setError('');
      queryClient.invalidateQueries({ queryKey: ['serviceChecks', id] });
      queryClient.invalidateQueries({ queryKey: ['serviceCheckOverview'] });
      queryClient.invalidateQueries({ queryKey: ['incidents'] });
      queryClient.invalidateQueries({ queryKey: ['serviceIncidents', id] });
    },
    onError: (requestError) => { setError(apiErrorMessage(requestError)); setNotice(''); }
  });
  const remove = useMutation({
    mutationFn: () => api.delete(`/services/${id}`),
    onSuccess: () => { queryClient.invalidateQueries({ queryKey: ['services'] }); navigate('/services'); },
    onError: (requestError) => setError(apiErrorMessage(requestError))
  });

  if (serviceQuery.isPending) return <LoadingState label="Loading service details…" />;
  if (serviceQuery.error) return <ErrorState message={apiErrorMessage(serviceQuery.error)} onRetry={() => serviceQuery.refetch()} />;
  if (!service) return <EmptyState title="Service not found" description="This service may have been deleted or you may not have access." action={<Link to="/services" className="btn-secondary"><ArrowLeft className="h-4 w-4" /> Back to services</Link>} />;

  return (
    <>
      <PageHeading eyebrow="Service details" title={service.name} description={service.healthUrl} action={<div className="flex flex-wrap gap-2"><button onClick={() => runCheck.mutate()} disabled={runCheck.isPending} className="btn-primary"><Play className="h-4 w-4" />{runCheck.isPending ? 'Checking…' : 'Run check now'}</button><button onClick={() => { if (window.confirm(`Delete ${service.name}?`)) remove.mutate(); }} className="btn-danger"><Trash2 className="h-4 w-4" /> Delete</button></div>} />
      {notice && <div className="mb-4"><InlineNotice>{notice}</InlineNotice></div>}{error && <div className="mb-4"><InlineNotice tone="error">{error}</InlineNotice></div>}
      <div className="grid gap-5 xl:grid-cols-[0.85fr_1.5fr]">
        <section className="space-y-5">
          <div className="panel p-5"><div className="flex items-center justify-between"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Current health</p><div className="mt-3">{latest ? <StatusBadge status={latest.status} /> : <StatusBadge status="UNKNOWN" />}</div></div><div className="grid h-11 w-11 place-items-center rounded-xl bg-cyan-50 text-cyan-700"><Activity className="h-5 w-5" /></div></div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Response time</p><p className="mt-1 text-lg font-bold text-slate-900">{latest ? `${latest.responseTime} ms` : '—'}</p></div><div><p className="text-xs text-slate-500">Last checked</p><p className="mt-1 text-sm font-semibold text-slate-900">{latest ? formatDate(latest.checkedAt) : 'No checks'}</p></div></div></div>
          <div className="panel p-5"><h3 className="font-bold text-slate-900">Configuration</h3><dl className="mt-4 space-y-3 text-sm"><div className="flex justify-between gap-4"><dt className="text-slate-500">Interval</dt><dd className="font-semibold text-slate-800">Every {service.checkInterval} seconds</dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Monitoring</dt><dd><StatusBadge status={service.isActive ? 'ACTIVE' : 'PAUSED'} /></dd></div><div className="flex justify-between gap-4"><dt className="text-slate-500">Created</dt><dd className="text-right font-medium text-slate-700">{formatDate(service.createdAt)}</dd></div></dl><a href={service.healthUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-cyan-800 hover:text-cyan-950">Open health URL <ExternalLink className="h-3.5 w-3.5" /></a></div>
          <div className="panel p-5"><div className="flex items-center justify-between"><h3 className="font-bold text-slate-900">Related activity</h3><Clock3 className="h-4 w-4 text-slate-400" /></div><div className="mt-4 space-y-4"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Incidents</p>{incidentsQuery.isPending ? <p className="mt-2 text-xs text-slate-400">Loading…</p> : (incidentsQuery.data || []).length === 0 ? <p className="mt-2 text-sm text-slate-500">No incidents recorded.</p> : <div className="mt-2 space-y-2">{incidentsQuery.data.slice(0, 3).map((incident) => <Link key={incident._id} to={`/incidents/${incident._id}`} className="block text-sm font-medium text-slate-700 hover:text-cyan-800">{incident.title} <StatusBadge status={incident.status} /></Link>)}</div>}</div><div className="border-t border-slate-100 pt-4"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Deployments</p>{deploymentsQuery.isPending ? <p className="mt-2 text-xs text-slate-400">Loading…</p> : (deploymentsQuery.data || []).length === 0 ? <p className="mt-2 text-sm text-slate-500">No deployments recorded.</p> : <div className="mt-2 space-y-2">{deploymentsQuery.data.slice(0, 3).map((deployment) => <p key={deployment._id} className="flex justify-between gap-3 text-sm"><span className="font-semibold text-slate-800">{deployment.version}</span><span className="text-slate-500">{formatDate(deployment.deployedAt)}</span></p>)}</div>}</div></div></div>
        </section>
        <section className="panel overflow-hidden"><div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-slate-900">Health-check history</h3><p className="mt-1 text-xs text-slate-500">Most recent persisted checks for this service</p></div><span className="rounded-lg bg-slate-100 px-2 py-1 text-xs font-bold text-slate-600">{checks.length} checks</span></div>{checksQuery.isPending ? <div className="p-5"><LoadingState label="Loading health-check history…" /></div> : checksQuery.error ? <div className="p-5"><ErrorState message={apiErrorMessage(checksQuery.error)} onRetry={() => checksQuery.refetch()} /></div> : checks.length === 0 ? <div className="p-5"><EmptyState title="No health checks yet" description="A scheduled or manual check will show up here once it has run." /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="table-head border-b border-slate-100"><th className="px-5 py-3">Result</th><th className="px-5 py-3">HTTP</th><th className="px-5 py-3">Response time</th><th className="px-5 py-3">Checked at</th></tr></thead><tbody className="divide-y divide-slate-100">{checks.map((check) => <tr key={check._id} className="align-top"><td className="px-5 py-4"><StatusBadge status={check.status} />{check.errorMessage && <p className="mt-2 max-w-xs text-xs leading-5 text-rose-700">{check.errorMessage}</p>}</td><td className="px-5 py-4 text-sm text-slate-600">{check.statusCode ?? '—'}</td><td className="px-5 py-4 text-sm font-semibold text-slate-700">{check.responseTime} ms</td><td className="px-5 py-4 text-xs text-slate-500">{formatDate(check.checkedAt)}</td></tr>)}</tbody></table></div>}</section>
      </div>
    </>
  );
}
