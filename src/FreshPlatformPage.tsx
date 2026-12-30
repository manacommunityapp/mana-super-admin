import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createFreshApi } from '@manacommunityapp/api-sdk';
import type {
  FreshCitySummary,
  FreshFulfilmentLocationSummary,
  FreshPendingPricing,
  FreshPnlDashboard,
  FreshRecallSummary,
  FreshVendorCapability,
} from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';

const freshApi = createFreshApi(api);
type Tab = 'pnl' | 'cities' | 'approvals' | 'recalls';

export default function FreshPlatformPage() {
  const [tab, setTab] = useState<Tab>('pnl');
  const [pnl, setPnl] = useState<FreshPnlDashboard | null>(null);
  const [cities, setCities] = useState<FreshCitySummary[]>([]);
  const [locations, setLocations] = useState<FreshFulfilmentLocationSummary[]>([]);
  const [capabilities, setCapabilities] = useState<FreshVendorCapability[]>([]);
  const [pendingPricing, setPendingPricing] = useState<FreshPendingPricing[]>([]);
  const [recalls, setRecalls] = useState<FreshRecallSummary[]>([]);

  const [cityCode, setCityCode] = useState('');
  const [cityName, setCityName] = useState('');
  const [cityState, setCityState] = useState('');
  const [darkStoreName, setDarkStoreName] = useState('');

  const [recallProductId, setRecallProductId] = useState('');
  const [recallBatch, setRecallBatch] = useState('');
  const [recallReason, setRecallReason] = useState('');
  const [recallSeverity, setRecallSeverity] = useState<'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');

  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const loads = trackLoads();
      const [pnlData, cityList, locList, capList, priceList, recallList] = await Promise.all([
        loads.load('profit and loss', freshApi.getPnlDashboard(), null),
        loads.load('cities', freshApi.getCities(), []),
        loads.load('locations', freshApi.getLocations(), []),
        loads.load('pending capabilities', freshApi.getPendingCapabilities(), []),
        loads.load('pending prices', freshApi.getPendingPricingApprovals(), []),
        loads.load('recalls', freshApi.getRecalls(), []),
      ]);
      setPnl(pnlData);
      setCities(cityList);
      setLocations(locList);
      setCapabilities(capList);
      setPendingPricing(priceList);
      setRecalls(recallList);
      setProblems(loads.problems());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to load Mana Fresh platform console.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function launchCity(e: FormEvent) {
    e.preventDefault();
    if (!cityCode.trim() || !cityName.trim() || !cityState.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.launchCity({
        code: cityCode.trim().toUpperCase(),
        name: cityName.trim(),
        state: cityState.trim(),
        darkStoreName: darkStoreName.trim() || undefined,
      });
      setCityCode(''); setCityName(''); setCityState(''); setDarkStoreName('');
      setNotice('New Fresh city & dark store launched.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'City launch failed.');
    } finally {
      setBusy(false);
    }
  }

  async function triggerRecall(e: FormEvent) {
    e.preventDefault();
    if (!recallProductId || !recallReason.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await freshApi.initiateRecall({
        vendorProductId: Number(recallProductId),
        batchNumber: recallBatch.trim() || undefined,
        severity: recallSeverity,
        reason: recallReason.trim(),
      });
      setRecallProductId(''); setRecallBatch(''); setRecallReason('');
      setNotice('Product recall initiated.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Recall initiation failed.');
    } finally {
      setBusy(false);
    }
  }

  async function runAction(request: () => Promise<unknown>) {
    setBusy(true);
    setError('');
    setNotice('');
    try {
      await request();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not complete that action.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Mana Fresh Platform Control"
        description="City & dark-store expansion, vendor capability & pricing approvals, weekly settlements, product recalls, and P&L telemetry."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
        {([
          ['pnl', 'P&L & Settlements'],
          ['cities', `Cities (${countOf(problems, cities.length, 'cities')}) & Hubs (${countOf(problems, locations.length, 'locations')})`],
          ['approvals', `Approvals (${countOf(problems, capabilities.length + pendingPricing.length, 'pending capabilities', 'pending prices')})`],
          ['recalls', `Food Recalls (${countOf(problems, recalls.length, 'recalls')})`],
        ] as const).map(([key, label]) => (
          <Button key={key} size="sm" variant={tab === key ? 'primary' : 'ghost'} onClick={() => setTab(key)}>
            {label}
          </Button>
        ))}
      </div>

      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading Fresh platform telemetry" /></div> : tab === 'pnl' ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Fresh GMV" value={countOf(problems, `₹${Number(pnl?.gmv ?? 0).toLocaleString()}`, 'profit and loss')} />
            <StatCard label="Platform Revenue" value={countOf(problems, `₹${Number(pnl?.platformRevenue ?? 0).toLocaleString()}`, 'profit and loss')} />
            <StatCard label="Take Rate" value={countOf(problems, `${pnl?.takeRatePercent ?? 0}%`, 'profit and loss')} />
            <StatCard label="Commissions" value={countOf(problems, `₹${Number(pnl?.totalCommissions ?? 0).toLocaleString()}`, 'profit and loss')} />
          </div>
          <Card><CardContent className="space-y-3 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[var(--foreground)]">Vendor P&amp;L Breakdown ({countOf(problems, pnl?.vendorPnl?.length ?? 0, 'profit and loss')})</h2>
              <Button size="sm" disabled={busy} onClick={() => void runAction(async () => { const res = await freshApi.runWeeklySettlements(); setNotice(`Generated ${res.length} weekly settlements.`); })}>
                Run Weekly Settlements
              </Button>
            </div>
            <div className="space-y-2 text-sm">
              {(pnl?.vendorPnl ?? []).map((row) => (
                <div key={row.vendorId} className="mana-card-subtle flex flex-wrap justify-between p-3">
                  <span className="font-semibold text-[var(--foreground)]">{row.vendorName}</span>
                  <span className="font-mono text-xs tabular-nums">Gross ₹{row.grossSales} · Comm ₹{row.commission} · Net ₹{row.netPayable}</span>
                </div>
              ))}
            </div>
          </CardContent></Card>
        </div>
      ) : tab === 'cities' ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Launch Fresh City &amp; Initial Dark Store</h2>
            <form className="grid gap-2" onSubmit={(e) => void launchCity(e)}>
              <Input placeholder="City Code (e.g. HYD)" value={cityCode} onChange={(e) => setCityCode(e.target.value)} />
              <Input placeholder="City Name (e.g. Hyderabad)" value={cityName} onChange={(e) => setCityName(e.target.value)} />
              <Input placeholder="State (e.g. Telangana)" value={cityState} onChange={(e) => setCityState(e.target.value)} />
              <Input placeholder="Initial Dark Store Name" value={darkStoreName} onChange={(e) => setDarkStoreName(e.target.value)} />
              <Button size="sm" type="submit" disabled={busy}>Launch City</Button>
            </form>
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5 text-sm">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Active Cities &amp; Zones ({countOf(problems, cities.length, 'cities')})</h2>
            {cities.map((c) => (
              <div key={c.id} className="mana-card-subtle p-3">
                <div className="flex justify-between font-semibold"><span>{c.name} ({c.code})</span><Badge variant={c.isActive ? 'success' : 'default'}>{c.state}</Badge></div>
                <div className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">Zones: {c.serviceZones?.length ?? 0} · Hours: {c.operatingHours}</div>
              </div>
            ))}
          </CardContent></Card>
        </div>
      ) : tab === 'approvals' ? (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5 text-sm">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Pending Vendor Capabilities ({countOf(problems, capabilities.length, 'pending capabilities')})</h2>
            {capabilities.map((c) => (
              <div key={c.id} className="mana-card-subtle flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <div className="font-semibold text-[var(--foreground)]">{c.vendorBusinessName || `Vendor #${c.vendorId}`}</div>
                  <div className="font-mono text-xs text-[var(--muted-foreground)]">{c.capabilityType} · FSSAI {c.fssaiLicenseNumber || '—'}</div>
                </div>
                <div className="flex gap-2">
                  <Button size="sm" disabled={busy} onClick={() => void runAction(() => freshApi.reviewCapability(c.id, true))}>Approve</Button>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(() => freshApi.reviewCapability(c.id, false, 'Incomplete docs'))}>Reject</Button>
                </div>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-3 p-5 text-sm">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Pending Pricing Approvals ({countOf(problems, pendingPricing.length, 'pending prices')})</h2>
            {pendingPricing.map((p) => (
              <div key={p.id} className="mana-card-subtle flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <div className="font-semibold text-[var(--foreground)]">{p.productName || `Product #${p.vendorProductId}`}</div>
                  <div className="font-mono text-xs text-[var(--muted-foreground)]">Cost ₹{p.vendorCostPrice} · Resident ₹{p.residentSellingPrice}</div>
                </div>
                <Button size="sm" disabled={busy} onClick={() => void runAction(() => freshApi.approvePricing(p.id))}>Approve</Button>
              </div>
            ))}
          </CardContent></Card>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-3 p-5">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Initiate Food Safety Recall</h2>
            <form className="grid gap-2" onSubmit={(e) => void triggerRecall(e)}>
              <Input type="number" placeholder="Vendor Product ID" value={recallProductId} onChange={(e) => setRecallProductId(e.target.value)} />
              <Input placeholder="Batch Number (optional)" value={recallBatch} onChange={(e) => setRecallBatch(e.target.value)} />
              <select className="mana-select" value={recallSeverity} onChange={(e) => setRecallSeverity(e.target.value as 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL')}>
                <option value="LOW">LOW</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="HIGH">HIGH</option>
                <option value="CRITICAL">CRITICAL</option>
              </select>
              <Input placeholder="Recall reason" value={recallReason} onChange={(e) => setRecallReason(e.target.value)} />
              <Button size="sm" variant="danger" type="submit" disabled={busy}>Initiate Recall</Button>
            </form>
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5 text-sm">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Active &amp; Past Recalls ({countOf(problems, recalls.length, 'recalls')})</h2>
            {recalls.map((r) => (
              <div key={r.id} className="mana-card-subtle flex flex-wrap items-center justify-between gap-2 p-3">
                <div>
                  <div className="font-semibold text-[var(--foreground)]">{r.recallReference || `Recall #${r.id}`} · {r.productName || 'Product'}</div>
                  <div className="font-mono text-xs text-[var(--muted-foreground)]">{r.severity} · {r.reason}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge>{r.status}</Badge>
                  {r.status !== 'COMPLETED' ? (
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(() => freshApi.processRecallRefunds(r.id))}>Process Refunds</Button>
                  ) : null}
                </div>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
