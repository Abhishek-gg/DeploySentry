import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowLeft, CheckCircle2, Clock3, GitCommitHorizontal, Rocket } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import api, { apiErrorMessage } from '../lib/api.js';
import { formatDate } from '../lib/format.js';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';

export default function IncidentDetailPage() {
  const { id } = useParams();
  const incidentQuery = useQuery({ queryKey: ['incident', id], queryFn: () => api.get(`/incidents/${id}`).then(({ data }) => data.incident) });
  const servicesQuery = useQuery({ queryKey: ['services'], queryFn: () => api.get('/services').then(({ data }) => data.services) });
  if (incidentQuery.isPending) return <LoadingState label="Loading incident…" />;
  if (incidentQuery.error) return <ErrorState message={apiErrorMessage(incidentQuery.error)} onRetry={() => incidentQuery.refetch()} />;
  const incident = incidentQuery.data;
  if (!incident) return <EmptyState title="Incident not found" description="This incident may no longer be available." action={<Link to="/incidents" className="btn-secondary"><ArrowLeft className="h-4 w-4" /> Incident list</Link>} />;
  const service = (servicesQuery.data || []).find((item) => item._id === incident.serviceId);
  const correlations = incident.possibleCorrelations;
  const deployments = correlations?.deployments || [];

  return (
    <>
      <PageHeading eyebrow="Incident detail" title={incident.title} description={service ? `${service.name} · ${service.healthUrl}` : 'Service incident record'} action={<Link to="/incidents" className="btn-secondary"><ArrowLeft className="h-4 w-4" /> All incidents</Link>} />
      <div className="grid gap-5 xl:grid-cols-[0.9fr_1.4fr]">
        <section className="space-y-5"><div className="panel p-5"><div className="flex items-center justify-between"><p className="text-xs font-bold uppercase tracking-wider text-slate-400">Incident status</p><AlertTriangle className={`h-5 w-5 ${incident.status === 'OPEN' ? 'text-rose-600' : 'text-slate-400'}`} /></div><div className="mt-3 flex gap-2"><StatusBadge status={incident.status} /><StatusBadge status={incident.severity}>{incident.severity}</StatusBadge></div><dl className="mt-5 space-y-4 border-t border-slate-100 pt-4 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-500">Started</dt><dd className="text-right font-semibold text-slate-800">{formatDate(incident.startedAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Last failure</dt><dd className="text-right font-semibold text-slate-800">{formatDate(incident.lastFailureAt)}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Resolved</dt><dd className="text-right font-semibold text-slate-800">{incident.resolvedAt ? formatDate(incident.resolvedAt) : '—'}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Failure checks</dt><dd className="font-bold text-slate-900">{incident.failureCount}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Recovery checks</dt><dd className="font-bold text-slate-900">{incident.recoveryCount}</dd></div></dl></div><div className="rounded-2xl border border-indigo-100 bg-indigo-50/70 p-5"><div className="flex items-center gap-2 text-sm font-bold text-indigo-950"><Clock3 className="h-4 w-4" /> Incident rule</div><p className="mt-2 text-sm leading-6 text-indigo-900/75">An incident opens after three consecutive failed health checks and resolves after two consecutive successful checks.</p></div></section>
        <section className="panel overflow-hidden"><div className="border-b border-amber-200 bg-amber-50/80 px-5 py-4"><div className="flex items-start gap-3"><div className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-amber-100 text-amber-800"><Rocket className="h-4 w-4" /></div><div><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-amber-950">Deployment correlations</h3><span className="rounded-full border border-amber-300 bg-white/60 px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-amber-800">Temporal association</span></div><p className="mt-1 text-xs leading-5 text-amber-900/75">{correlations?.note || 'Nearby deployments are temporal associations, not confirmed causes.'}</p></div></div></div>{deployments.length === 0 ? <div className="p-5"><EmptyState title="No nearby deployments" description="No deployments for this service were recorded in the 30 minutes before the incident opened." /></div> : <div className="divide-y divide-slate-100">{deployments.map((deployment) => <div key={deployment.id} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Rocket className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><p className="font-bold text-slate-900">{deployment.version}</p><StatusBadge status={deployment.status} /><StatusBadge status={deployment.environment.toUpperCase()}>{deployment.environment}</StatusBadge></div><div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-500"><span>Deployed {formatDate(deployment.deployedAt)}</span>{deployment.commitHash && <span className="inline-flex items-center gap-1"><GitCommitHorizontal className="h-3.5 w-3.5" />{deployment.commitHash}</span>}</div></div><span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700"><CheckCircle2 className="h-3.5 w-3.5" /> Possible correlation</span></div>)}</div>}</section>
      </div>
    </>
  );
}
