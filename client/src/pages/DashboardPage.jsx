import { useMemo } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Activity, AlertTriangle, ArrowRight, ArrowUpRight, CircleCheck, Clock3, Rocket, Server } from 'lucide-react';
import { Link } from 'react-router-dom';
import api from '../lib/api.js';
import { formatDate, timeAgo } from '../lib/format.js';
import MetricCard from '../components/MetricCard.jsx';
import PageHeading from '../components/PageHeading.jsx';
import StatusBadge from '../components/StatusBadge.jsx';
import { EmptyState, ErrorState, LoadingState } from '../components/States.jsx';

const getServices = () => api.get('/services').then(({ data }) => data.services);
const getIncidents = () => api.get('/incidents', { params: { status: 'OPEN' } }).then(({ data }) => data.incidents);
const getDeployments = () => api.get('/deployments').then(({ data }) => data.deployments);

export default function DashboardPage() {
  const servicesQuery = useQuery({ queryKey: ['services'], queryFn: getServices });
  const incidentsQuery = useQuery({ queryKey: ['incidents', 'OPEN'], queryFn: getIncidents });
  const deploymentsQuery = useQuery({ queryKey: ['deployments'], queryFn: getDeployments });
  const services = servicesQuery.data || [];
  const checkQueries = useQueries({ queries: services.map((service) => ({
    queryKey: ['serviceChecks', service._id, 1],
    queryFn: () => api.get(`/services/${service._id}/checks?limit=1`).then(({ data }) => data.healthChecks),
    staleTime: 20_000
  })) });
  const serviceHealth = useMemo(() => services.map((service, index) => ({
    service,
    check: checkQueries[index]?.data?.[0] || null,
    loading: checkQueries[index]?.isPending
  })), [services, checkQueries]);
  const healthy = serviceHealth.filter(({ check }) => check?.status === 'UP').length;
  const failing = serviceHealth.filter(({ check }) => check?.status === 'DOWN').length;
  const unknown = services.length - healthy - failing;
  const loading = servicesQuery.isPending || incidentsQuery.isPending || deploymentsQuery.isPending || checkQueries.some((query) => query.isPending);
  const errorQuery = servicesQuery.error || incidentsQuery.error || deploymentsQuery.error || checkQueries.find((query) => query.error)?.error;
  const incidents = incidentsQuery.data || [];
  const deployments = deploymentsQuery.data || [];
  const serviceNames = Object.fromEntries(services.map((service) => [service._id, service.name]));
  const recentDeployments = deployments.slice(0, 4);
  const openIncidents = incidents.slice(0, 4);

  return (
    <>
      <PageHeading eyebrow="Operations center" title="Good morning, here's your system pulse." description="A live view of service availability, incidents and recent releases." action={<div className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500"><Clock3 className="mr-1.5 inline h-4 w-4 text-cyan-700" />Updated {formatDate(new Date(), { hour: 'numeric', minute: '2-digit', year: undefined })}</div>} />
      {errorQuery && <div className="mb-6"><ErrorState message={errorQuery.response?.data?.error || errorQuery.message} onRetry={() => { servicesQuery.refetch(); incidentsQuery.refetch(); deploymentsQuery.refetch(); checkQueries.forEach((query) => query.refetch()); }} /></div>}
      {loading && !servicesQuery.data ? <LoadingState label="Loading your monitoring workspace…" /> : <>
        <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <MetricCard label="Tracked services" value={services.length} detail="Services in your workspace" icon={Server} tone="cyan" />
          <MetricCard label="Healthy" value={healthy} detail={unknown ? `${unknown} awaiting a check` : 'Latest check is passing'} icon={CircleCheck} tone="emerald" />
          <MetricCard label="Failing" value={failing} detail="Latest recorded check is down" icon={Activity} tone="rose" />
          <MetricCard label="Open incidents" value={incidents.length} detail="Needs attention" icon={AlertTriangle} tone="indigo" />
        </section>

        <section className="mt-6 grid gap-6 xl:grid-cols-[1.45fr_0.85fr]">
          <div className="panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-slate-900">Service health overview</h3><p className="mt-1 text-xs text-slate-500">Latest health check for each registered service</p></div><Link to="/services" className="text-xs font-bold text-cyan-800 hover:text-cyan-950">All services <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link></div>
            {services.length === 0 ? <div className="p-5"><EmptyState title="No services monitored yet" description="Add a service to start collecting real health checks." action={<Link to="/services" className="btn-primary">Add a service</Link>} /></div> : <div className="overflow-x-auto"><table className="w-full min-w-[600px] text-left"><thead><tr className="table-head border-b border-slate-100"><th className="px-5 py-3">Service</th><th className="px-5 py-3">Status</th><th className="px-5 py-3">Response</th><th className="px-5 py-3">Last check</th><th className="px-5 py-3" /></tr></thead><tbody className="divide-y divide-slate-100">{serviceHealth.slice(0, 6).map(({ service, check, loading: checkLoading }) => <tr key={service._id} className="hover:bg-slate-50/80"><td className="px-5 py-4"><Link to={`/services/${service._id}`} className="font-semibold text-slate-900 hover:text-cyan-800">{service.name}</Link><p className="mt-1 max-w-[280px] truncate text-xs text-slate-400">{service.healthUrl}</p></td><td className="px-5 py-4">{checkLoading ? <span className="text-xs text-slate-400">Checking…</span> : <StatusBadge status={check?.status || 'UNKNOWN'} />}</td><td className="px-5 py-4 text-sm text-slate-600">{check ? `${check.responseTime} ms` : '—'}</td><td className="px-5 py-4 text-xs text-slate-500">{check ? timeAgo(check.checkedAt) : 'No checks yet'}</td><td className="px-5 py-4 text-right"><Link to={`/services/${service._id}`} aria-label={`Open ${service.name}`} className="text-slate-400 hover:text-slate-900"><ArrowUpRight className="h-4 w-4" /></Link></td></tr>)}</tbody></table></div>}
          </div>
          <div className="panel p-5">
            <div className="flex items-center justify-between"><div><h3 className="font-bold text-slate-900">Open incidents</h3><p className="mt-1 text-xs text-slate-500">Active service disruptions</p></div><span className="rounded-lg bg-rose-50 px-2 py-1 text-xs font-bold text-rose-700">{incidents.length} open</span></div>
            {openIncidents.length === 0 ? <div className="mt-5 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/60 p-5 text-center"><CircleCheck className="mx-auto h-7 w-7 text-emerald-600" /><p className="mt-2 text-sm font-semibold text-emerald-900">All clear</p><p className="mt-1 text-xs text-emerald-700">No open incidents right now.</p></div> : <div className="mt-4 space-y-3">{openIncidents.map((incident) => <Link key={incident._id} to={`/incidents/${incident._id}`} className="block rounded-xl border border-slate-100 p-3 transition hover:border-rose-200 hover:bg-rose-50/40"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-900">{incident.title}</p><p className="mt-1 truncate text-xs text-slate-500">{serviceNames[incident.serviceId] || 'Service'} · started {timeAgo(incident.startedAt)}</p></div><StatusBadge status="OPEN" /></div></Link>)}</div>}
            <Link to="/incidents" className="mt-4 block text-xs font-bold text-cyan-800 hover:text-cyan-950">View incident history <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link>
          </div>
        </section>

        <section className="panel mt-6 overflow-hidden">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4"><div><h3 className="font-bold text-slate-900">Recent deployments</h3><p className="mt-1 text-xs text-slate-500">Latest versions recorded across your services</p></div><Link to="/deployments" className="text-xs font-bold text-cyan-800 hover:text-cyan-950">Deployment history <ArrowRight className="ml-1 inline h-3.5 w-3.5" /></Link></div>
          {recentDeployments.length === 0 ? <div className="p-5"><EmptyState title="No deployments recorded" description="Deployment records will appear here as your team ships changes." action={<Link to="/deployments" className="btn-secondary">Record a deployment</Link>} /></div> : <div className="grid divide-y divide-slate-100 md:grid-cols-2 md:divide-x md:divide-y-0">{recentDeployments.map((deployment) => <div key={deployment._id} className="flex items-center gap-3 p-5"><div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Rocket className="h-5 w-5" /></div><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><p className="truncate text-sm font-bold text-slate-900">{deployment.version}</p><StatusBadge status={deployment.status} /></div><p className="mt-1 truncate text-xs text-slate-500">{serviceNames[deployment.serviceId] || 'Service'} · {deployment.environment}</p></div><time className="shrink-0 text-xs text-slate-400">{timeAgo(deployment.deployedAt)}</time></div>)}</div>}
        </section>
      </>}
    </>
  );
}
