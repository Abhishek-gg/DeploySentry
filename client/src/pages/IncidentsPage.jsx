import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, ArrowRight, ShieldCheck } from 'lucide-react';
import { Link } from 'react-router-dom';
import api, { apiErrorMessage } from '../lib/api.js';
import { formatDate, timeAgo } from '../lib/format.js';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';

const filters = [
  { label: 'All incidents', value: '' },
  { label: 'Open', value: 'OPEN' },
  { label: 'Resolved', value: 'RESOLVED' }
];

export default function IncidentsPage() {
  const [status, setStatus] = useState('');
  const incidentsQuery = useQuery({
    queryKey: ['incidents', status || 'ALL'],
    queryFn: () => api.get('/incidents', { params: status ? { status } : {} }).then(({ data }) => data.incidents)
  });
  const servicesQuery = useQuery({ queryKey: ['services'], queryFn: () => api.get('/services').then(({ data }) => data.services) });
  const services = servicesQuery.data || [];
  const names = Object.fromEntries(services.map((service) => [service._id, service.name]));
  const incidents = incidentsQuery.data || [];

  return (
    <>
      <PageHeading eyebrow="Incident intelligence" title="Incidents" description="Review service disruptions, recovery progress, and deployments recorded near the start of an incident." />
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3"><div className="flex rounded-xl border border-slate-200 bg-white p-1 shadow-panel">{filters.map((filter) => <button key={filter.value || 'all'} onClick={() => setStatus(filter.value)} className={`rounded-lg px-3 py-2 text-xs font-bold transition ${status === filter.value ? 'bg-slate-950 text-white' : 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'}`}>{filter.label}</button>)}</div><span className="text-xs font-medium text-slate-500">{incidents.length} {incidents.length === 1 ? 'incident' : 'incidents'}</span></div>
      {incidentsQuery.isPending ? <LoadingState label="Loading incidents…" /> : incidentsQuery.error ? <ErrorState message={apiErrorMessage(incidentsQuery.error)} onRetry={() => incidentsQuery.refetch()} /> : incidents.length === 0 ? <EmptyState title={status === 'OPEN' ? 'No open incidents' : 'No incidents found'} description={status === 'OPEN' ? 'Your monitored services are currently clear.' : 'Incidents will appear after the health-check engine detects a sustained outage.'} /> : <div className="space-y-3">{incidents.map((incident) => <Link key={incident._id} to={`/incidents/${incident._id}`} className="panel group block p-4 transition hover:border-cyan-200 hover:shadow-lg sm:p-5"><div className="flex flex-col gap-4 sm:flex-row sm:items-center"><div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${incident.status === 'OPEN' ? 'bg-rose-50 text-rose-700' : 'bg-slate-100 text-slate-500'}`}><AlertTriangle className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><h3 className="font-bold text-slate-900 group-hover:text-cyan-900">{incident.title}</h3><StatusBadge status={incident.status} /><StatusBadge status={incident.severity}>{incident.severity}</StatusBadge></div><p className="mt-1 truncate text-sm text-slate-500">{names[incident.serviceId] || `Service ${String(incident.serviceId).slice(-6)}`} · {incident.failureCount} failed checks · started {timeAgo(incident.startedAt)}</p></div><div className="flex items-center justify-between gap-4 sm:justify-end"><div className="text-left sm:text-right"><p className="text-xs font-semibold text-slate-500">{incident.possibleCorrelations?.deployments?.length || 0} nearby deployments</p><p className="mt-1 text-xs text-slate-400">{formatDate(incident.startedAt)}</p></div><ArrowRight className="h-4 w-4 text-slate-300 transition group-hover:translate-x-1 group-hover:text-cyan-700" /></div></div></Link>)}</div>}
    </>
  );
}
