import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
type PayTab = 'platform' | 'community' | 'analytics';
const platformApi = createPlatformAdminApi(api);
const GATEWAYS = ['CASHFREE', 'RAZORPAY', 'MANA_PAY', 'BBPS'];

function isoOffset(daysAgo: number): string {
  return new Date(Date.now() - daysAgo * 86_400_000).toISOString().slice(0, 10);
}

export default function PaymentSettingsAnalyticsPage() {
  const [tab, setTab] = useState<PayTab>('platform');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [selectedCommunityId, setSelectedCommunityId] = useState('');
  const [from, setFrom] = useState(() => isoOffset(29));
  const [to, setTo] = useState(() => isoOffset(0));

  // Platform payment config
  const [cashfreeEnabled, setCashfreeEnabled] = useState(true);
  const [razorpayEnabled, setRazorpayEnabled] = useState(false);
  const [manaPayEnabled, setManaPayEnabled] = useState(true);
  const [bbpsEnabled, setBbpsEnabled] = useState(false);
  const [platformDefaultGw, setPlatformDefaultGw] = useState('CASHFREE');
  const [convenienceFeePercent, setConvenienceFeePercent] = useState('0');
  const [maxTxnAmount, setMaxTxnAmount] = useState('500000');

  // Community payment settings
  const [allowedGateways, setAllowedGateways] = useState<string[]>(['CASHFREE']);
  const [communityDefaultGw, setCommunityDefaultGw] = useState('CASHFREE');
  const [fallbackGw, setFallbackGw] = useState('');
  const [manualPaymentEnabled, setManualPaymentEnabled] = useState(true);
  const [cashierCanRecord, setCashierCanRecord] = useState(true);
  const [paymentInstructions, setPaymentInstructions] = useState('');

  // Analytics
  const [analytics, setAnalytics] = useState<AnyRec | null>(null);

  const loadConfig = useCallback(async () => {
    setLoading(true);
    const [commRes, platRes, cSetRes] = await Promise.allSettled([
      platformApi.getCommunities(),
      api.get<AnyRec>('/admin/payment-config'),
      api.get<AnyRec>('/community/payment-settings'),
    ]);
    if (commRes.status === 'fulfilled') {
      setCommunities(commRes.value);
      if (commRes.value.length > 0 && !selectedCommunityId) {
        setSelectedCommunityId(String(commRes.value[0].id));
      }
    }
    if (platRes.status === 'fulfilled' && platRes.value) {
      const p = platRes.value;
      setCashfreeEnabled(Boolean(p.cashfreeEnabled));
      setRazorpayEnabled(Boolean(p.razorpayEnabled));
      setManaPayEnabled(Boolean(p.manaPayEnabled));
      setBbpsEnabled(Boolean(p.bbpsEnabled));
      if (p.defaultGateway) setPlatformDefaultGw(String(p.defaultGateway));
      if (p.convenienceFeePercent != null) setConvenienceFeePercent(String(p.convenienceFeePercent));
      if (p.maxTransactionAmount != null) setMaxTxnAmount(String(p.maxTransactionAmount));
    }
    if (cSetRes.status === 'fulfilled' && cSetRes.value) {
      const s = cSetRes.value;
      if (Array.isArray(s.allowedPaymentGateways)) setAllowedGateways(s.allowedPaymentGateways.map(String));
      if (s.defaultGateway) setCommunityDefaultGw(String(s.defaultGateway));
      if (s.fallbackGateway) setFallbackGw(String(s.fallbackGateway));
      if (s.manualPaymentEnabled != null) setManualPaymentEnabled(Boolean(s.manualPaymentEnabled));
      if (s.cashierCanRecordPayment != null) setCashierCanRecord(Boolean(s.cashierCanRecordPayment));
      if (s.paymentInstructions) setPaymentInstructions(String(s.paymentInstructions));
    }
    setLoading(false);
  }, [selectedCommunityId]);

  useEffect(() => { void loadConfig(); }, [loadConfig]);

  const loadAnalytics = useCallback(async () => {
    if (!selectedCommunityId) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await api.get<AnyRec>(`/admin/payments/analytics?communityId=${encodeURIComponent(selectedCommunityId)}&from=${from}&to=${to}`);
      setAnalytics(res ?? {});
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not load payment analytics.' });
      setAnalytics(null);
    } finally {
      setBusy(false);
    }
  }, [from, selectedCommunityId, to]);

  useEffect(() => {
    if (tab === 'analytics' && selectedCommunityId) {
      void loadAnalytics();
    }
  }, [loadAnalytics, selectedCommunityId, tab]);

  async function savePlatformConfig(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api.put('/admin/payment-config', {
        cashfreeEnabled,
        razorpayEnabled,
        manaPayEnabled,
        bbpsEnabled,
        defaultGateway: platformDefaultGw,
        convenienceFeePercent: Number(convenienceFeePercent) || 0,
        maxTransactionAmount: Number(maxTxnAmount) || 0,
      });
      setNotice({ variant: 'success', text: 'Platform payment configuration saved.' });
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not save platform payment config.' });
    } finally {
      setBusy(false);
    }
  }

  async function saveCommunitySettings(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api.put('/community/payment-settings', {
        allowedPaymentGateways: allowedGateways,
        defaultGateway: communityDefaultGw,
        fallbackGateway: fallbackGw || undefined,
        manualPaymentEnabled,
        manualPaymentModes: manualPaymentEnabled ? ['CASH', 'CHEQUE', 'UPI_OFFLINE', 'NEFT'] : [],
        cashierCanRecordPayment: cashierCanRecord,
        paymentInstructions: paymentInstructions.trim() || undefined,
      });
      setNotice({ variant: 'success', text: 'Community payment settings updated.' });
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not save community payment settings.' });
    } finally {
      setBusy(false);
    }
  }

  function toggleGateway(gw: string) {
    setAllowedGateways((prev) => prev.includes(gw) ? prev.filter((x) => x !== gw) : [...prev, gw]);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Payment Settings & Analytics"
        description="Editable platform gateway and community cashier configuration, separated from read-only community-scoped payment analytics."
        actions={
          <div role="tablist" className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
            <Button role="tab" aria-selected={tab === 'platform'} size="sm" variant={tab === 'platform' ? 'primary' : 'ghost'} onClick={() => setTab('platform')}>1. Platform Gateway</Button>
            <Button role="tab" aria-selected={tab === 'community'} size="sm" variant={tab === 'community' ? 'primary' : 'ghost'} onClick={() => setTab('community')}>2. Community Checkout</Button>
            <Button role="tab" aria-selected={tab === 'analytics'} size="sm" variant={tab === 'analytics' ? 'primary' : 'ghost'} onClick={() => setTab('analytics')}>3. Analytics (Read-only)</Button>
          </div>
        }
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading payment configuration" /></div> : null}

      {!loading && tab === 'platform' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Platform Payment Gateways</span>
              <Badge variant="primary">Editable Config</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="grid gap-4 md:grid-cols-2" onSubmit={(e) => void savePlatformConfig(e)}>
              <div className="mana-card-subtle space-y-2.5 p-4 text-sm text-[var(--foreground)]">
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--muted-foreground)]">Enabled Gateways</p>
                <label className="flex items-center gap-2.5"><input type="checkbox" checked={cashfreeEnabled} onChange={(e) => setCashfreeEnabled(e.target.checked)} /> <span className="font-mono text-xs">CASHFREE</span> Enabled</label>
                <label className="flex items-center gap-2.5"><input type="checkbox" checked={razorpayEnabled} onChange={(e) => setRazorpayEnabled(e.target.checked)} /> <span className="font-mono text-xs">RAZORPAY</span> Enabled</label>
                <label className="flex items-center gap-2.5"><input type="checkbox" checked={manaPayEnabled} onChange={(e) => setManaPayEnabled(e.target.checked)} /> <span className="font-mono text-xs">MANA_PAY</span> Wallet Enabled</label>
                <label className="flex items-center gap-2.5"><input type="checkbox" checked={bbpsEnabled} onChange={(e) => setBbpsEnabled(e.target.checked)} /> <span className="font-mono text-xs">BBPS</span> Enabled</label>
              </div>
              <div className="space-y-3">
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Default Gateway
                  <select className="mana-select mt-1 w-full font-mono" value={platformDefaultGw} onChange={(e) => setPlatformDefaultGw(e.target.value)}>
                    {GATEWAYS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Convenience Fee (%)
                  <Input type="number" step="0.01" className="font-mono tabular-nums" value={convenienceFeePercent} onChange={(e) => setConvenienceFeePercent(e.target.value)} />
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Max Transaction Amount (INR)
                  <Input type="number" className="font-mono tabular-nums" value={maxTxnAmount} onChange={(e) => setMaxTxnAmount(e.target.value)} />
                </label>
              </div>
              <div className="flex justify-end border-t border-[var(--border)] pt-3 md:col-span-2">
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Platform Payment Config'}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'community' ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Community Checkout &amp; Cashier Settings</span>
              <Badge variant="primary">Editable Config</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form className="space-y-4" onSubmit={(e) => void saveCommunitySettings(e)}>
              <div className="space-y-1.5">
                <span className="block text-xs font-semibold text-[var(--foreground)]">Allowed Gateways</span>
                <div className="flex flex-wrap gap-2">
                  {GATEWAYS.map((g) => (
                    <Button key={g} type="button" size="sm" variant={allowedGateways.includes(g) ? 'primary' : 'outline'} onClick={() => toggleGateway(g)}>{g}</Button>
                  ))}
                </div>
              </div>
              <div className="grid gap-3 md:grid-cols-2">
                <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Default Gateway
                  <select className="mana-select mt-1 w-full font-mono" value={communityDefaultGw} onChange={(e) => setCommunityDefaultGw(e.target.value)}>
                    {GATEWAYS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Fallback Gateway
                  <select className="mana-select mt-1 w-full font-mono" value={fallbackGw} onChange={(e) => setFallbackGw(e.target.value)}>
                    <option value="">None</option>
                    {GATEWAYS.map((g) => <option key={g} value={g}>{g}</option>)}
                  </select>
                </label>
              </div>
              <div className="mana-card-subtle flex flex-wrap gap-5 p-3.5 text-sm text-[var(--foreground)]">
                <label className="flex items-center gap-2"><input type="checkbox" checked={manualPaymentEnabled} onChange={(e) => setManualPaymentEnabled(e.target.checked)} /> Allow Manual / Offline Payments</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={cashierCanRecord} onChange={(e) => setCashierCanRecord(e.target.checked)} /> Cashier Can Record Payments</label>
              </div>
              <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">
                Resident checkout instructions
                <Input placeholder="Checkout payment instructions for residents…" value={paymentInstructions} onChange={(e) => setPaymentInstructions(e.target.value)} />
              </label>
              <div className="flex justify-end border-t border-[var(--border)] pt-3">
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Community Payment Settings'}</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {!loading && tab === 'analytics' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-end justify-between gap-3 p-4">
              <div className="flex flex-wrap items-end gap-3">
                <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Community
                  <select className="mana-select mt-1 block" value={selectedCommunityId} onChange={(e) => setSelectedCommunityId(e.target.value)}>
                    {communities.map((c) => <option key={c.id} value={String(c.id)}>{c.name} (#{c.id})</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">From<Input type="date" className="mt-1" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">To<Input type="date" className="mt-1" value={to} onChange={(e) => setTo(e.target.value)} /></label>
                <Button size="sm" disabled={busy || !selectedCommunityId} onClick={() => void loadAnalytics()}>Load Analytics</Button>
              </div>
              <Badge variant="info">Read-only</Badge>
            </CardContent>
          </Card>

          {!analytics ? (
            <Card><CardContent className="p-6"><EmptyState title="No payment analytics loaded" description="Select a community and date range to view payment metrics." /></CardContent></Card>
          ) : (
            <>
              <div className="grid gap-4 md:grid-cols-4">
                <StatCard label="Total Volume" value={String(analytics.totalAmount ?? analytics.grossVolume ?? 0)} />
                <StatCard label="Transactions" value={String(analytics.totalTransactions ?? analytics.transactionCount ?? 0)} />
                <StatCard label="Success Rate" value={analytics.successRate != null ? `${Number(analytics.successRate).toFixed(1)}%` : '—'} />
                <StatCard label="Failed / Pending" value={String(analytics.failedCount ?? analytics.failedTransactions ?? 0)} />
              </div>
              <Card>
                <CardHeader><CardTitle>Payment Metrics Breakdown</CardTitle></CardHeader>
                <CardContent className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {Object.entries(analytics).filter(([, v]) => typeof v !== 'object' || v === null).map(([k, v]) => (
                    <div key={k} className="mana-card-subtle flex items-center justify-between px-3 py-2.5 text-sm">
                      <span className="font-mono text-xs text-[var(--muted-foreground)]">{k}</span>
                      <Badge>{v == null ? '—' : String(v)}</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}
