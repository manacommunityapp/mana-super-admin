import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPlatformAdminApi, type PlatformAuditLogEntry, type PlatformBusinessRevenueSummary, type PlatformCommunitySummary, type PlatformUserPage } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, NotificationBanner, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
type Range = '30' | '90' | '365';
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const money = (amount: number | null | undefined) => amount == null ? '—' : new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(amount);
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
    ...(summary?.transactions?.paymentsFailed ? [{ label: 'Payments failed in selected period', detail: 'Review failed gateway callbacks and retries', value: summary.transactions.paymentsFailed.toLocaleString(), href: '/analytics', actionLabel: 'Inspect analytics', tone: 'rose' as const }] : []),
    ...(summary?.business?.overdueSettlements ? [{ label: 'Overdue vendor settlements', detail: 'Pending payout reconciliation', value: summary.business.overdueSettlements.toLocaleString(), href: '/platform-ops', actionLabel: 'Open operations', tone: 'amber' as const }] : []),
    ...(summary?.unavailableMetrics?.length ? [{ label: 'Metrics not reported by the API', detail: 'Partial telemetry coverage for selected period', value: summary.unavailableMetrics.length.toLocaleString(), href: '/analytics', actionLabel: 'View coverage', tone: 'info' as const }] : []),
  ];
  const go = (href: string) => onNavigate?.(href);
  const dateLabel = `${dates.from} — ${dates.to}`;

  if (loading && !summary && communities.length === 0) {
    return <div className="grid min-h-64 place-items-center"><Spinner label="Loading admin overview" /></div>;
  }

  return (
    <div className="space-y-4 pb-6">
      {/* Stitch Deep Indigo Hero Banner */}
      <section className="mana-hero-banner flex flex-col gap-4 rounded-2xl p-5 text-white shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="min-w-0 space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-indigo-200">Mana platform administration</p>
          <h1 className="text-xl font-bold tracking-tight text-white sm:text-2xl">Admin Control Center</h1>
          <p className="text-sm text-indigo-100">Platform-wide governance, settlement health, and module activity across all Mana communities.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="sr-only" htmlFor="overview-range">Date range</label>
          <select
            id="overview-range"
            value={range}
            onChange={(event) => setRange(event.target.value as Range)}
            className="h-10 rounded-lg border border-indigo-300/30 bg-[#2A358C]/90 px-3 text-sm font-semibold text-white focus:outline-none focus:ring-2 focus:ring-white/50"
          >
            <option value="30" className="bg-[#121936] text-white">Last 30 days</option>
            <option value="90" className="bg-[#121936] text-white">Last 90 days</option>
            <option value="365" className="bg-[#121936] text-white">Last year</option>
          </select>
          <button
            type="button"
            disabled={loading}
            onClick={() => setRefreshKey((key) => key + 1)}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-white px-3.5 text-sm font-semibold text-[#4F46E5] shadow-xs transition-colors hover:bg-indigo-50 disabled:opacity-60"
          >
            <span>{loading ? 'Refreshing…' : '↻ Refresh data'}</span>
          </button>
        </div>
      </section>

      {error ? (
        <NotificationBanner variant="error">
          Overview metrics could not be loaded: {error}
        </NotificationBanner>
      ) : null}

      {/* 4 Primary KPI Cards */}
      <section aria-label="Platform key metrics" className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
        <Kpi
          label="Platform users"
          value={users?.totalElements?.toLocaleString() ?? '—'}
          badge="Registered"
          badgeVariant="success"
          note="All tenant accounts"
        />
        <Kpi
          label="Active communities"
          value={communities.length ? activeCommunities.toLocaleString() : '—'}
          badge={`${communities.length.toLocaleString()} total`}
          badgeVariant="info"
          note="Verified directory footprint"
        />
        <Kpi
          label="Payment volume"
          value={money(summary?.revenue?.gmv)}
          badge="GMV"
          badgeVariant="primary"
          note={dateLabel}
        />
        <Kpi
          label="Active modules"
          value={communities.length ? activeModules.toLocaleString() : '—'}
          badge={`${summary?.modules?.length ?? 0} active`}
          badgeVariant="default"
          note="Enabled across tenants"
        />
      </section>

      {/* Needs Attention (2 cols) + Platform Snapshot & Quick Actions (1 col) */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--foreground)]">Needs attention</h2>
                <p className="text-xs text-[var(--muted-foreground)]">Live operational exceptions &amp; partial-telemetry notices</p>
              </div>
              <Badge variant={attention.length ? 'warning' : 'success'}>
                {attention.length ? `${attention.length} item${attention.length === 1 ? '' : 's'}` : 'All clear'}
              </Badge>
            </div>
            <div className="flex flex-col gap-3">
              {attention.map((item) => (
                <div
                  key={item.label}
                  className={`flex flex-col justify-between gap-3 rounded-lg border p-3.5 sm:flex-row sm:items-center ${
                    item.tone === 'rose'
                      ? 'border-rose-500/30 bg-rose-500/10'
                      : item.tone === 'amber'
                        ? 'border-amber-500/30 bg-amber-500/10'
                        : 'border-cyan-500/30 bg-cyan-500/10'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-[var(--foreground)]">{item.label}</span>
                      <span className="font-mono text-sm font-bold tabular-nums text-[var(--foreground)]">{item.value}</span>
                    </div>
                    <p className="text-xs text-[var(--muted-foreground)]">{item.detail}</p>
                  </div>
                  <Button size="sm" variant="outline" className="shrink-0" onClick={() => go(item.href)}>
                    {item.actionLabel}
                  </Button>
                </div>
              ))}
              {!attention.length ? (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--mana-bg-subtle)] p-5 text-sm text-[var(--muted-foreground)]">
                  No payment failures, overdue settlements, or missing telemetry signals were reported for {dateLabel}.
                </div>
              ) : null}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="flex h-full flex-col justify-between gap-4 p-4 sm:p-5">
            <div>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-[var(--foreground)]">Platform snapshot</h2>
                <Badge variant="success">Live data</Badge>
              </div>
              <p className="text-xs text-[var(--muted-foreground)]">Settled platform totals ({dateLabel})</p>
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <SnapshotTile label="Commission rev." value={money(summary?.revenue?.commission)} />
              <SnapshotTile label="Successful txns" value={summary?.transactions?.paymentsSucceeded?.toLocaleString() ?? '—'} />
              <SnapshotTile label="Active vendors" value={summary?.business?.activeVendors?.toLocaleString() ?? '—'} />
              <SnapshotTile label="Paying tenants" value={summary?.business?.activePayingCommunities?.toLocaleString() ?? '—'} />
            </div>
            <div className="space-y-2 border-t border-[var(--border)] pt-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">Quick actions</p>
              <div className="flex flex-wrap gap-1.5">
                {[
                  ['Communities', '/communities'],
                  ['Users', '/users'],
                  ['Subscriptions', '/subscriptions'],
                  ['Platform Settings', '/settings'],
                  ['Audit Logs', '/audit-logs'],
                ].map(([label, href]) => (
                  <button
                    key={href}
                    type="button"
                    onClick={() => go(href)}
                    className="inline-flex h-8 items-center rounded-lg border border-[var(--border)] bg-[var(--mana-bg-elevated)] px-2.5 text-xs font-semibold text-[var(--foreground)] transition-colors hover:border-[var(--primary)] hover:bg-[var(--mana-accent-soft)]"
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Community Activity Table (2 cols) + Business Pulse & Recent Admin Activity (1 col) */}
      <section className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="flex h-full flex-col gap-4 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold text-[var(--foreground)]">Community activity by module</h2>
                <p className="text-xs text-[var(--muted-foreground)]">Aggregated module usage &amp; transaction volume ({dateLabel})</p>
              </div>
              <button type="button" onClick={() => go('/analytics')} className="text-xs font-semibold text-[var(--primary)] hover:underline">
                Open Analytics Hub →
              </button>
            </div>
            {summary?.modules?.length ? (
              <>
                <div className="hidden overflow-x-auto sm:block">
                  <table className="w-full border-collapse text-left text-sm">
                    <thead>
                      <tr className="border-b border-[var(--border)] text-[11px] font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">
                        <th className="py-2.5 pr-4">Module</th>
                        <th className="px-4 py-2.5 text-right">Active users</th>
                        <th className="px-4 py-2.5 text-right">Orders</th>
                        <th className="py-2.5 pl-4 text-right">Volume</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {summary.modules.slice(0, 6).map((module) => (
                        <tr key={module.module} className="hover:bg-[var(--mana-bg-subtle)]">
                          <td className="py-3 pr-4">
                            <span className="font-mono text-xs font-semibold text-[var(--foreground)]">{module.module}</span>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-[var(--foreground)]">{module.activeUsers.toLocaleString()}</td>
                          <td className="px-4 py-3 text-right tabular-nums text-[var(--foreground)]">{module.orderCount.toLocaleString()}</td>
                          <td className="py-3 pl-4 text-right font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]">{money(module.grossPaymentVolume)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="flex flex-col gap-2 sm:hidden">
                  {summary.modules.slice(0, 6).map((module) => (
                    <div key={module.module} className="flex items-center justify-between rounded-lg border border-[var(--border)] bg-[var(--mana-bg-subtle)] p-3">
                      <div className="min-w-0">
                        <p className="truncate font-mono text-xs font-semibold text-[var(--foreground)]">{module.module}</p>
                        <p className="font-mono text-[11px] text-[var(--muted-foreground)] tabular-nums">
                          {module.activeUsers.toLocaleString()} users · {module.orderCount.toLocaleString()} orders
                        </p>
                      </div>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[var(--foreground)]">{money(module.grossPaymentVolume)}</span>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <p className="py-6 text-sm text-[var(--muted-foreground)]">No module activity was returned for this period.</p>
            )}
          </CardContent>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--foreground)]">Business pulse</h2>
                <button type="button" onClick={() => go('/users')} className="text-xs font-semibold text-[var(--primary)] hover:underline">
                  KYC directory →
                </button>
              </div>
              <div className="divide-y divide-[var(--border)] text-sm">
                <PulseRow label="Payments started" value={summary?.transactions?.paymentsStarted?.toLocaleString() ?? '—'} />
                <PulseRow label="Payments failed" value={summary?.transactions?.paymentsFailed?.toLocaleString() ?? '—'} tone="danger" />
                <PulseRow label="Completed orders" value={summary?.business?.completedOrders?.toLocaleString() ?? '—'} tone="success" />
                <PulseRow label="Completed bookings" value={summary?.business?.completedBookings?.toLocaleString() ?? '—'} tone="success" />
              </div>
            </CardContent>
          </Card>

          <Card className="flex-1">
            <CardContent className="space-y-3 p-4 sm:p-5">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-[var(--foreground)]">Recent admin activity</h2>
                <button type="button" onClick={() => go('/audit-logs')} className="text-xs font-semibold text-[var(--primary)] hover:underline">
                  All logs
                </button>
              </div>
              {activity.length ? (
                <ul className="divide-y divide-[var(--border)]">
                  {activity.map((entry) => (
                    <li key={entry.id} className="py-2.5 first:pt-0 last:pb-0">
                      <p className="text-xs font-semibold text-[var(--foreground)]">
                        {entry.action}{' '}
                        <span className="font-mono font-normal text-[var(--muted-foreground)]">
                          {entry.module}{entry.entityName ? ` · ${entry.entityName}` : ''}
                        </span>
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-[var(--muted-foreground)]">
                        {entry.userId != null ? `usr_${entry.userId}` : 'system'} · {shortTime(entry.createdAt)}
                      </p>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="py-4 text-xs text-[var(--muted-foreground)]">No audit events are available right now.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </section>
    </div>
  );
}

function Kpi({
  label,
  value,
  badge,
  badgeVariant,
  note,
}: {
  label: string;
  value: string;
  badge: string;
  badgeVariant: 'default' | 'primary' | 'success' | 'warning' | 'danger' | 'info';
  note: string;
}) {
  return (
    <Card className="card-hover-lift">
      <CardContent className="flex h-full flex-col justify-between gap-2.5 p-4">
        <span className="text-xs font-semibold text-[var(--muted-foreground)]">{label}</span>
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="text-xl font-bold tracking-tight tabular-nums text-[var(--foreground)] sm:text-2xl">{value}</span>
          <Badge variant={badgeVariant}>{badge}</Badge>
        </div>
        <span className="truncate text-xs text-[var(--muted-foreground)]">{note}</span>
      </CardContent>
    </Card>
  );
}

function SnapshotTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="mana-card-subtle flex flex-col gap-1 p-3">
      <span className="text-xs text-[var(--muted-foreground)]">{label}</span>
      <span className="text-sm font-bold tabular-nums text-[var(--foreground)]">{value}</span>
    </div>
  );
}

function PulseRow({ label, value, tone }: { label: string; value: string; tone?: 'success' | 'danger' }) {
  const valueClass =
    tone === 'danger'
      ? 'text-[var(--mana-danger)]'
      : tone === 'success'
        ? 'text-[var(--mana-success)]'
        : 'text-[var(--foreground)]';
  return (
    <div className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
      <span className="text-xs text-[var(--muted-foreground)]">{label}</span>
      <span className={`font-mono text-sm font-bold tabular-nums ${valueClass}`}>{value}</span>
    </div>
  );
}
