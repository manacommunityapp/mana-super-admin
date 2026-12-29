import { useCallback, useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
const platformApi = createPlatformAdminApi(api);

function isoOffset(daysAgo: number): string {
  const d = new Date(Date.now() - daysAgo * 86_400_000);
  return d.toISOString().slice(0, 10);
}

function numOf(obj: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const val = obj[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '0';
}

export default function PilotKpisPage() {
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [communityId, setCommunityId] = useState('');
  const [from, setFrom] = useState(() => isoOffset(29));
  const [to, setTo] = useState(() => isoOffset(0));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [kpis, setKpis] = useState<AnyRec | null>(null);

  useEffect(() => {
    void platformApi.getCommunities().then((rows) => {
      setCommunities(rows);
      if (rows.length > 0 && !communityId) setCommunityId(String(rows[0].id));
    }).catch(() => {});
  }, []);

  const loadKpis = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ from, to });
      if (communityId) params.set('communityId', communityId);
      const data = await api.get<AnyRec>(`/admin/analytics/pilot-kpis?${params.toString()}`);
      setKpis(data ?? {});
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load pilot KPIs.');
      setKpis(null);
    } finally {
      setLoading(false);
    }
  }, [communityId, from, to]);

  useEffect(() => { void loadKpis(); }, [loadKpis]);

  const scalarEntries = kpis
    ? Object.entries(kpis).filter(([, v]) => v === null || typeof v !== 'object')
    : [];
  const nestedSections = kpis
    ? Object.entries(kpis).filter(([, v]) => v !== null && typeof v === 'object' && !Array.isArray(v))
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Community-Scoped Pilot KPIs"
        description="Track adoption, activation, engagement, and unit economics per pilot community over a custom date window."
        actions={<Button variant="outline" size="sm" disabled={loading} onClick={() => void loadKpis()}>Refresh</Button>}
      />

      <Card>
        <CardContent className="flex flex-wrap items-end gap-3 p-4">
          <label className="space-y-1 text-xs font-medium text-slate-600">Community
            <select
              className="block rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              value={communityId}
              onChange={(e) => setCommunityId(e.target.value)}
            >
              <option value="">Default / Active Community</option>
              {communities.map((c) => <option key={c.id} value={String(c.id)}>{c.name} (#{c.id})</option>)}
            </select>
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-600">From
            <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="space-y-1 text-xs font-medium text-slate-600">To
            <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <Button size="sm" disabled={loading} onClick={() => void loadKpis()}>Run KPI Query</Button>
        </CardContent>
      </Card>

      {error ? <NotificationBanner variant="error" onDismiss={() => setError('')}>{error}</NotificationBanner> : null}

      {loading ? (
        <div className="grid min-h-40 place-items-center"><Spinner label="Loading pilot KPIs" /></div>
      ) : !kpis ? (
        <Card><CardContent className="p-6"><EmptyState title="No KPI data" description="Choose a community and date range to compute pilot metrics." /></CardContent></Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-4">
            <StatCard label="Active Residents" value={numOf(kpis, 'activeResidents', 'weeklyActiveUsers', 'dau')} />
            <StatCard label="Signups" value={numOf(kpis, 'signups', 'totalResidents', 'registeredUsers')} />
            <StatCard label="Activated Residents" value={numOf(kpis, 'activatedResidents', 'kycVerifiedResidents')} />
            <StatCard label="Transactions" value={numOf(kpis, 'paymentCount', 'totalTransactions', 'ordersCount')} />
          </div>

          {scalarEntries.length > 0 ? (
            <Card>
              <CardHeader><CardTitle>KPI Breakdown</CardTitle></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {scalarEntries.map(([k, v]) => (
                  <div key={k} className="flex items-center justify-between rounded-lg border p-3 text-sm">
                    <span className="text-slate-600">{k}</span>
                    <Badge>{v == null ? '—' : String(v)}</Badge>
                  </div>
                ))}
              </CardContent>
            </Card>
          ) : null}

          {nestedSections.length > 0 ? (
            <div className="grid gap-4 md:grid-cols-2">
              {nestedSections.map(([section, obj]) => (
                <Card key={section}>
                  <CardHeader><CardTitle>{section}</CardTitle></CardHeader>
                  <CardContent className="space-y-2 text-sm">
                    {Object.entries(obj as AnyRec).map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between rounded border px-3 py-2">
                        <span className="text-slate-600">{k}</span>
                        <span className="font-semibold">{typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—')}</span>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
