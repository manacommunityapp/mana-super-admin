import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPlatformAdminApi, type PlatformAuditLogEntry, type PlatformBusinessRevenueSummary, type PlatformCommunitySummary, type PlatformUserPage } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
type Range = '30' | '90' | '365';
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const money = (amount: number | null | undefined) => amount == null ? '—' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
const shortTime = (value: string) => {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const minutes = Math.max(0, Math.floor((Date.now() - date.getTime()) / 60_000));
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 1440) return `${Math.floor(minutes / 60)}h ago`;
  return `${Math.floor(minutes / 1440)}d ago`;
};

interface Props { onNavigate?: (href: string) => void }

export default function OverviewPage({ onNavigate }: Props) {
  const [range, setRange] = useState<Range>('30');
  const [summary, setSummary] = useState<PlatformBusinessRevenueSummary | null>(null);
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [users, setUsers] = useState<PlatformUserPage | null>(null);
  const [activity, setActivity] = useState<PlatformAuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const dates = useMemo(() => {
    const toDate = new Date();
    const fromDate = new Date(toDate);
    fromDate.setDate(fromDate.getDate() - Number(range));
    return { from: localDate(fromDate), to: localDate(toDate) };
  }, [range]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    const [revenueResult, communityResult, userResult, auditResult] = await Promise.allSettled([
      platformApi.getBusinessRevenueSummary(dates.from, dates.to),
      platformApi.getCommunities(),
      platformApi.getUsers(0, 1),
      platformApi.getAuditLogs({ page: 0, size: 6 }),
    ]);
    if (revenueResult.status === 'fulfilled') setSummary(revenueResult.value);
    else setError(revenueResult.reason instanceof Error ? revenueResult.reason.message : 'Could not load platform overview metrics.');
    if (communityResult.status === 'fulfilled') setCommunities(communityResult.value);
    if (userResult.status === 'fulfilled') setUsers(userResult.value);
    if (auditResult.status === 'fulfilled') setActivity(auditResult.value.content ?? []);
    setLoading(false);
  }, [dates, refreshKey]);

  useEffect(() => { void load(); }, [load]);

  const activeCommunities = communities.filter((community) => community.active !== false).length;
  const activeModules = new Set(communities.flatMap((community) => community.enabledModules ?? [])).size;
  const attention = [
    ...(summary?.transactions?.paymentsFailed ? [{ label: 'Payments failed in selected period', value: summary.transactions.paymentsFailed.toLocaleString(), href: '/analytics', tone: 'amber' }] : []),
    ...(summary?.business?.overdueSettlements ? [{ label: 'Overdue settlements', value: summary.business.overdueSettlements.toLocaleString(), href: '/platform-ops', tone: 'rose' }] : []),
    ...(summary?.unavailableMetrics?.length ? [{ label: 'Metrics not reported by the API', value: summary.unavailableMetrics.length.toLocaleString(), href: '/analytics', tone: 'slate' }] : []),
  ];
  const go = (href: string) => onNavigate?.(href);
  const dateLabel = `${dates.from} — ${dates.to}`;

  if (loading && !summary && communities.length === 0) return <div className="grid min-h-64 place-items-center"><Spinner label="Loading admin overview" /></div>;

  return <div className="space-y-5 pb-6">
    <section className="flex flex-wrap items-end justify-between gap-4 rounded-2xl border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/70 to-sky-50 px-5 py-5 shadow-sm sm:px-7">
      <div>
        <p className="mb-1 text-xs font-bold uppercase tracking-[.16em] text-indigo-600">Mana platform administration</p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-3xl">Admin Control Center</h1>
        <p className="mt-1 text-sm text-slate-600">Your platform operations, community footprint, and business activity in one view.</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="overview-range">Date range</label>
        <select id="overview-range" value={range} onChange={(event) => setRange(event.target.value as Range)} className="rounded-xl border border-indigo-100 bg-white px-3 py-2.5 text-sm font-semibold text-slate-800 shadow-sm">
          <option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="365">Last year</option>
        </select>
        <Button variant="outline" disabled={loading} onClick={() => setRefreshKey((key) => key + 1)}>{loading ? 'Refreshing…' : '↻ Refresh'}</Button>
      </div>
    </section>

    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">Overview metrics could not be loaded: {error}</p>}
    <section aria-label="Platform key metrics" className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi label="Platform users" value={users?.totalElements?.toLocaleString() ?? '—'} note="Registered accounts" color="indigo" icon="♟" />
      <Kpi label="Active communities" value={communities.length ? activeCommunities.toLocaleString() : '—'} note={`${communities.length.toLocaleString()} in directory`} color="emerald" icon="⌂" />
      <Kpi label="Payment volume" value={money(summary?.revenue?.gmv)} note={`Selected period · ${dateLabel}`} color="blue" icon="₹" />
      <Kpi label="Active modules" value={communities.length ? activeModules.toLocaleString() : '—'} note={`${summary?.modules?.length ?? 0} with activity`} color="violet" icon="▦" />
    </section>

    <section className="grid gap-4 xl:grid-cols-[1.02fr_1.45fr_1fr]">
      <Card><CardContent className="p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><h2 className="font-bold text-slate-950">Needs attention</h2><button onClick={() => go('/platform-ops')} className="text-xs font-bold text-indigo-700 hover:underline">Open operations →</button></div>
        <div className="divide-y divide-slate-100">
          {attention.map((item) => <button key={item.label} onClick={() => go(item.href)} className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-slate-50">
            <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl text-sm font-bold ${item.tone === 'rose' ? 'bg-rose-100 text-rose-700' : item.tone === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>!</span>
            <span className="min-w-0 flex-1 text-sm font-medium text-slate-800">{item.label}</span><span className="text-lg font-bold text-slate-950">{item.value}</span>
          </button>)}
          {!attention.length && <p className="px-4 py-7 text-sm text-slate-500">No payment or settlement issues were reported for this period.</p>}
        </div>
      </CardContent></Card>

      <Card><CardContent className="p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-4 py-4"><div><h2 className="font-bold text-slate-950">Community activity</h2><p className="mt-0.5 text-xs text-slate-500">Module usage and transactions · {dateLabel}</p></div><button onClick={() => go('/analytics')} className="text-xs font-bold text-indigo-700 hover:underline">View analytics →</button></div>
        {summary?.modules?.length ? <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><th className="px-4 py-2.5">Module</th><th className="px-3 py-2.5 text-right">Active users</th><th className="px-3 py-2.5 text-right">Orders</th><th className="px-4 py-2.5 text-right">Volume</th></tr></thead><tbody>{summary.modules.slice(0, 6).map((module) => <tr key={module.module} className="border-t border-slate-100"><td className="px-4 py-3 font-semibold text-slate-800">{module.module}</td><td className="px-3 py-3 text-right tabular-nums">{module.activeUsers.toLocaleString()}</td><td className="px-3 py-3 text-right tabular-nums">{module.orderCount.toLocaleString()}</td><td className="px-4 py-3 text-right font-semibold tabular-nums">{money(module.grossPaymentVolume)}</td></tr>)}</tbody></table></div> : <p className="px-4 py-8 text-sm text-slate-500">No module activity was returned for this period.</p>}
      </CardContent></Card>

      <Card><CardContent className="p-4">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-950">Platform snapshot</h2><p className="mt-0.5 text-xs text-slate-500">Current directory and payment totals</p></div><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">Live data</span></div>
        <div className="space-y-4">
          <Snapshot label="Commission revenue" value={money(summary?.revenue?.commission)} />
          <Snapshot label="Successful payments" value={summary?.transactions?.paymentsSucceeded?.toLocaleString() ?? '—'} />
          <Snapshot label="Active vendors" value={summary?.business?.activeVendors?.toLocaleString() ?? '—'} />
          <Snapshot label="Paying communities" value={summary?.business?.activePayingCommunities?.toLocaleString() ?? '—'} />
          <div className="rounded-xl bg-indigo-50 p-3"><p className="text-xs font-semibold text-indigo-700">KYC and verification</p><p className="mt-1 text-sm text-indigo-950">Review individual records in the Users workspace.</p><button onClick={() => go('/users')} className="mt-2 text-xs font-bold text-indigo-700 hover:underline">Open user directory →</button></div>
        </div>
      </CardContent></Card>
    </section>

    <section className="rounded-2xl border border-indigo-100 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-3 flex items-center justify-between"><div><h2 className="font-bold text-slate-950">Quick actions</h2><p className="mt-0.5 text-xs text-slate-500">Jump to common platform administration tasks.</p></div><span className="text-lg text-indigo-600">✦</span></div>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
        <Action title="Manage communities" description="Directory and module access" onClick={() => go('/communities')} />
        <Action title="Review users" description="Accounts and verification" onClick={() => go('/users')} />
        <Action title="Subscriptions" description="Plans and billing status" onClick={() => go('/subscriptions')} />
        <Action title="Platform settings" description="Configuration and controls" onClick={() => go('/settings')} />
        <Action title="Audit logs" description="Recent administrative events" onClick={() => go('/audit-logs')} />
      </div>
    </section>

    <section className="grid gap-4 lg:grid-cols-[1.55fr_1fr]">
      <Card><CardContent className="p-0">
        <div className="flex items-center justify-between border-b border-slate-100 px-4 py-4"><div><h2 className="font-bold text-slate-950">Recent admin activity</h2><p className="mt-0.5 text-xs text-slate-500">Latest recorded platform audit events</p></div><button onClick={() => go('/audit-logs')} className="text-xs font-bold text-indigo-700 hover:underline">View all →</button></div>
        {activity.length ? <div className="divide-y divide-slate-100">{activity.map((entry) => <div key={entry.id} className="grid gap-x-3 gap-y-1 px-4 py-3 text-sm sm:grid-cols-[1fr_1.2fr_auto]"><span className="font-semibold text-slate-800">{entry.action}</span><span className="text-slate-600">{entry.module}{entry.entityName ? ` · ${entry.entityName}` : ''}</span><span className="text-xs text-slate-500 sm:text-right">{shortTime(entry.createdAt)}</span></div>)}</div> : <p className="px-4 py-7 text-sm text-slate-500">No audit events are available right now.</p>}
      </CardContent></Card>
      <Card><CardContent className="p-4">
        <div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold text-slate-950">Business pulse</h2><p className="mt-0.5 text-xs text-slate-500">Selected period transaction performance</p></div><span className="text-xl text-emerald-600">↗</span></div>
        <div className="grid grid-cols-2 gap-3"><Pulse label="Payments started" value={summary?.transactions?.paymentsStarted?.toLocaleString() ?? '—'} /><Pulse label="Payments failed" value={summary?.transactions?.paymentsFailed?.toLocaleString() ?? '—'} /><Pulse label="Completed orders" value={summary?.business?.completedOrders?.toLocaleString() ?? '—'} /><Pulse label="Completed bookings" value={summary?.business?.completedBookings?.toLocaleString() ?? '—'} /></div>
        <p className="mt-4 border-t border-slate-100 pt-3 text-xs text-slate-500">Metrics shown are returned by platform APIs for {dateLabel}. Unreported values are left blank.</p>
      </CardContent></Card>
    </section>
  </div>;
}

function Kpi({ label, value, note, color, icon }: { label: string; value: string; note: string; color: string; icon: string }) {
  const palette: Record<string, string> = { indigo: 'from-indigo-50 to-white text-indigo-700 ring-indigo-100', emerald: 'from-emerald-50 to-white text-emerald-700 ring-emerald-100', blue: 'from-sky-50 to-white text-sky-700 ring-sky-100', violet: 'from-violet-50 to-white text-violet-700 ring-violet-100' };
  return <div className={`rounded-2xl bg-gradient-to-br p-4 shadow-sm ring-1 ${palette[color]}`}><div className="flex items-start justify-between"><div><p className="text-sm font-semibold text-slate-600">{label}</p><p className="mt-2 text-2xl font-extrabold tracking-tight text-slate-950">{value}</p></div><span className="grid h-11 w-11 place-items-center rounded-xl bg-white/80 text-xl font-bold shadow-sm">{icon}</span></div><p className="mt-3 truncate text-xs font-medium text-slate-500">{note}</p></div>;
}
function Snapshot({ label, value }: { label: string; value: string }) { return <div className="flex items-center justify-between border-b border-slate-100 pb-3 last:border-0 last:pb-0"><span className="text-sm text-slate-600">{label}</span><span className="text-sm font-bold tabular-nums text-slate-950">{value}</span></div>; }
function Action({ title, description, onClick }: { title: string; description: string; onClick: () => void }) { return <button onClick={onClick} className="rounded-xl border border-slate-200 bg-gradient-to-br from-white to-indigo-50/50 p-3 text-left transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-sm"><span className="block text-sm font-bold text-indigo-950">{title} <span className="text-indigo-600">→</span></span><span className="mt-1 block text-xs text-slate-500">{description}</span></button>; }
function Pulse({ label, value }: { label: string; value: string }) { return <div className="rounded-xl bg-slate-50 p-3"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-lg font-bold tabular-nums text-slate-950">{value}</p></div>; }
