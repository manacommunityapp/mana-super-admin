import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformBusinessRevenueSummary } from '@manacommunityapp/api-sdk';
import { Card, CardContent, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
const today = new Date();
const localDate = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const money = (amount: number | null | undefined) => amount == null ? 'Not available' : new Intl.NumberFormat(undefined, { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(amount);

interface OpenPlatformFunnel {
  users?: {
    total?: number;
    standaloneNonResidents?: number;
    linkedResidents?: number;
  };
  discovery?: {
    publicSearchListings?: number;
    publicResourcePolicies?: number;
    promotedResourcePolicies?: number;
  };
  engagement?: {
    savedPersonalAddresses?: number;
    openPlayExternalJoined?: number;
    openPlayActivePaymentHolds?: number;
    externalCircleMemberships?: number;
  };
  generatedAt?: string;
}

export default function OverviewPage() {
  const [summary, setSummary] = useState<PlatformBusinessRevenueSummary | null>(null);
  const [funnel, setFunnel] = useState<OpenPlatformFunnel | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const from = localDate(new Date(today.getFullYear(), today.getMonth(), 1));
  const to = localDate(today);
  useEffect(() => {
    let active = true;
    platformApi.getBusinessRevenueSummary(from, to)
      .then((result) => {
        if (!active) return;
        if (!result || Array.isArray(result) || !result.revenue || !result.transactions || !result.business) {
          setError('Platform business metrics returned an unexpected format.');
          return;
        }
        setSummary(result);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load platform business metrics.'); })
      .finally(() => { if (active) setLoading(false); });

    api.get<OpenPlatformFunnel>('/v1/admin/open-platform/funnel')
      .then((res) => {
        if (!active || !res || Array.isArray(res) || typeof res !== 'object') return;
        if (!res.users && !res.discovery && !res.engagement) return;
        setFunnel(res);
      })
      .catch(() => { /* Optional widget — keep Overview healthy if backend hasn't deployed funnel API yet */ });
    return () => { active = false; };
  }, [from, to]);
  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading platform business metrics" /></div>;
  return <div className="space-y-5">
    <PageHeader title="Platform overview" description={`Business and revenue metrics from ${from} through ${to}.`} />
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
    {summary ? <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Gross payment volume" value={money(summary.revenue.gmv)} />
        <StatCard label="Commission revenue" value={money(summary.revenue.commission)} />
        <StatCard label="Payments succeeded" value={summary.transactions.paymentsSucceeded.toLocaleString()} />
        <StatCard label="Active vendors" value={summary.business.activeVendors.toLocaleString()} />
        <StatCard label="Paying communities" value={summary.business.activePayingCommunities?.toLocaleString() ?? 'Not available'} />
        <StatCard label="Completed orders" value={summary.business.completedOrders.toLocaleString()} />
        <StatCard label="Completed bookings" value={summary.business.completedBookings.toLocaleString()} />
        <StatCard label="Refunded amount" value={money(summary.business.refundedAmount)} />
      </div>
      <Card><CardContent className="space-y-3 p-5"><h2 className="font-semibold">Module activity</h2>{(summary.modules ?? []).length ? <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b text-slate-500"><th className="py-2">Module</th><th>Active users</th><th>Orders</th><th>Payment volume</th><th>Commission</th></tr></thead><tbody>{(summary.modules ?? []).map((module) => <tr className="border-b last:border-0" key={module.module}><td className="py-2 font-medium">{module.module}</td><td>{module.activeUsers.toLocaleString()}</td><td>{module.orderCount.toLocaleString()}</td><td>{money(module.grossPaymentVolume)}</td><td>{money(module.actualCommissionRevenue)}</td></tr>)}</tbody></table></div> : <p className="text-sm text-slate-500">No module activity was returned for this period.</p>}{(summary.unavailableMetrics ?? []).length ? <p className="text-xs text-slate-500">Unavailable metrics: {(summary.unavailableMetrics ?? []).join(', ')}</p> : null}</CardContent></Card>
    </> : null}
    {funnel ? (
      <Card>
        <CardContent className="space-y-3 p-5">
          <h2 className="font-semibold">Open User Platform Funnel</h2>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Standalone non-residents" value={(funnel.users?.standaloneNonResidents ?? 0).toLocaleString()} />
            <StatCard label="Linked residents" value={(funnel.users?.linkedResidents ?? 0).toLocaleString()} />
            <StatCard label="Public discovery listings" value={(funnel.discovery?.publicSearchListings ?? 0).toLocaleString()} />
            <StatCard label="Public resource policies" value={(funnel.discovery?.publicResourcePolicies ?? 0).toLocaleString()} />
            <StatCard label="Promoted listings" value={(funnel.discovery?.promotedResourcePolicies ?? 0).toLocaleString()} />
            <StatCard label="Saved personal addresses" value={(funnel.engagement?.savedPersonalAddresses ?? 0).toLocaleString()} />
            <StatCard label="Open Play external players" value={(funnel.engagement?.openPlayExternalJoined ?? 0).toLocaleString()} />
            <StatCard label="Open Play payment holds" value={(funnel.engagement?.openPlayActivePaymentHolds ?? 0).toLocaleString()} />
            <StatCard label="External circle members" value={(funnel.engagement?.externalCircleMemberships ?? 0).toLocaleString()} />
          </div>
          {funnel.generatedAt ? <p className="text-xs text-slate-500">Snapshot generated: {funnel.generatedAt}</p> : null}
        </CardContent>
      </Card>
    ) : null}
  </div>;
}
