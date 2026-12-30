import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary, type PlatformSubscription, type PlatformSubscriptionRequest, type PlatformSubscriptionStatus } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, Input, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { localDate } from './lib/dates';

const platformApi = createPlatformAdminApi(api);
const states: PlatformSubscriptionStatus[] = ['ACTIVE', 'TRIALING', 'PAST_DUE', 'PAUSED', 'CANCELLED', 'EXPIRED'];
type Draft = { communityId: string; externalReference: string; planCode: string; planName: string; recurringAmount: string; billingPeriodMonths: string; status: PlatformSubscriptionStatus; currentPeriodStart: string; currentPeriodEnd: string };
const emptyDraft = (): Draft => ({ communityId: '', externalReference: '', planCode: '', planName: '', recurringAmount: '0.00', billingPeriodMonths: '1', status: 'TRIALING', currentPeriodStart: localDate(), currentPeriodEnd: '' });
const statusVariant = (status: PlatformSubscriptionStatus) => status === 'ACTIVE' ? 'success' : status === 'PAST_DUE' ? 'warning' : status === 'CANCELLED' || status === 'EXPIRED' ? 'danger' : 'info';

export default function SubscriptionsPage() {
  const [items, setItems] = useState<PlatformSubscription[]>([]);
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const mounted = useRef(false);
  const generation = useRef(0);
  const mutation = useRef(false);
  const communityNames = useMemo(() => new Map(communities.map((community) => [community.id, community.name])), [communities]);

  async function refresh() {
    if (!mounted.current) return;
    const current = ++generation.current;
    setLoading(true);
    setError('');
    try {
      const [subscriptions, directory] = await Promise.all([platformApi.getSubscriptions(), platformApi.getCommunities()]);
      if (!mounted.current || current !== generation.current) return;
      setItems(subscriptions);
      setCommunities(directory);
      setError('');
      setLoadFailed(false);
    } catch (cause) { if (mounted.current && current === generation.current) { setLoadFailed(true); setItems([]); setCommunities([]); setDraft(null); setError(cause instanceof Error ? cause.message : 'Could not load subscriptions.'); } }
    finally { if (mounted.current && current === generation.current) setLoading(false); }
  }
  useEffect(() => { mounted.current = true; void refresh(); return () => { mounted.current = false; ++generation.current; }; }, []);

  function beginEdit(item?: PlatformSubscription) {
    if (loading || loadFailed || mutation.current) return;
    setEditingId(item?.id ?? null);
    setDraft(item ? { communityId: String(item.communityId), externalReference: item.externalReference ?? '', planCode: item.planCode, planName: item.planName, recurringAmount: String(item.recurringAmount), billingPeriodMonths: String(item.billingPeriodMonths), status: item.status, currentPeriodStart: item.currentPeriodStart, currentPeriodEnd: item.currentPeriodEnd ?? '' } : emptyDraft());
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || loading || loadFailed || mutation.current) return;
    const request: PlatformSubscriptionRequest = { communityId: Number(draft.communityId), externalReference: draft.externalReference.trim() || null, planCode: draft.planCode.trim(), planName: draft.planName.trim(), recurringAmount: Number(draft.recurringAmount), billingPeriodMonths: Number(draft.billingPeriodMonths), status: draft.status, currentPeriodStart: draft.currentPeriodStart, currentPeriodEnd: draft.currentPeriodEnd || null };
    if (!request.communityId || !request.planCode || !request.planName || !request.currentPeriodStart || !Number.isFinite(request.recurringAmount) || request.recurringAmount < 0 || ![1, 3, 6, 12].includes(request.billingPeriodMonths)) { setError('Enter a community, plan, non-negative amount, start date, and billing period of 1, 3, 6, or 12 months.'); return; }
    mutation.current = true; setSaving(true); setError('');
    try { if (editingId === null) await platformApi.createSubscription(request); else await platformApi.updateSubscription(editingId, request); setDraft(null); setEditingId(null); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save the subscription.'); }
    finally { mutation.current = false; if (mounted.current) setSaving(false); }
  }

  const columns: DataTableColumn<PlatformSubscription>[] = [
    {
      key: 'community',
      header: 'Community',
      cell: (item) => (
        <div>
          <span className="block font-semibold text-[var(--foreground)]">{communityNames.get(item.communityId) ?? `Community ${item.communityId}`}</span>
          <span className="block font-mono text-xs text-[var(--muted-foreground)]">comm_{item.communityId}</span>
        </div>
      ),
    },
    { key: 'plan', header: 'Plan', cell: (item) => <>{item.planName}<span className="block font-mono text-xs text-[var(--muted-foreground)]">{item.planCode}</span></> },
    { key: 'amount', header: 'Recurring amount', cell: (item) => <span className="font-mono tabular-nums">₹{item.recurringAmount.toFixed(2)} / {item.billingPeriodMonths} mo</span> },
    { key: 'period', header: 'Current period', cell: (item) => <span className="font-mono text-xs tabular-nums">{item.currentPeriodStart} – {item.currentPeriodEnd || 'Open'}</span> },
    { key: 'status', header: 'Status', cell: (item) => <Badge variant={statusVariant(item.status)}>{item.status.replace('_', ' ')}</Badge> },
    { key: 'action', header: 'Action', cell: (item) => <Button variant="outline" size="sm" disabled={loading || saving || loadFailed} onClick={() => beginEdit(item)}>Edit</Button> },
  ];
  const field = (label: string, key: keyof Draft, type = 'text') => (
    <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">
      {label}
      <Input required={['communityId', 'planCode', 'planName', 'recurringAmount', 'currentPeriodStart'].includes(key)} type={type} step={key === 'recurringAmount' ? '0.01' : undefined} min={key === 'recurringAmount' ? '0' : undefined} value={draft?.[key] ?? ''} onChange={(event) => setDraft((current) => current ? { ...current, [key]: event.target.value } : current)} />
    </label>
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Subscriptions"
        description="Manage community SaaS plans, billing periods, and subscription status."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {!draft ? <Button disabled={loading || saving || loadFailed} onClick={() => beginEdit()}>Add subscription</Button> : null}
            <Button variant="outline" disabled={loading || saving} onClick={() => void refresh()}>{loadFailed ? 'Retry' : 'Refresh'}</Button>
          </div>
        }
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {draft ? (
        <Card className="border-2 border-[var(--primary)]/40">
          <CardContent className="space-y-4 p-5">
            <h2 className="text-sm font-bold text-[var(--foreground)]">{editingId === null ? 'Add subscription' : `Edit subscription #${editingId}`}</h2>
            <form onSubmit={(event) => void save(event)}>
              <fieldset disabled={saving || loading || loadFailed} className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Community
                  <select required disabled={editingId !== null} className="mana-select mt-1 w-full disabled:opacity-60" value={draft.communityId} onChange={(event) => setDraft({ ...draft, communityId: event.target.value })}>
                    <option value="">Select community</option>
                    {communities.map((community) => <option key={community.id} value={community.id}>{community.name} (#{community.id})</option>)}
                  </select>
                </label>
                {field('Plan code', 'planCode')}{field('Plan name', 'planName')}{field('Recurring amount', 'recurringAmount', 'number')}
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Billing period
                  <select className="mana-select mt-1 w-full" value={draft.billingPeriodMonths} onChange={(event) => setDraft({ ...draft, billingPeriodMonths: event.target.value })}>
                    {[1, 3, 6, 12].map((months) => <option key={months} value={months}>{months} months</option>)}
                  </select>
                </label>
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">Status
                  <select className="mana-select mt-1 w-full" value={draft.status} onChange={(event) => setDraft({ ...draft, status: event.target.value as PlatformSubscriptionStatus })}>
                    {states.map((state) => <option key={state}>{state}</option>)}
                  </select>
                </label>
                {field('Period starts', 'currentPeriodStart', 'date')}{field('Period ends (optional)', 'currentPeriodEnd', 'date')}{field('External reference (optional)', 'externalReference')}
                <div className="flex items-end gap-2 sm:col-span-2 xl:col-span-3">
                  <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save subscription'}</Button>
                  <Button type="button" variant="outline" onClick={() => { setDraft(null); setEditingId(null); }}>Cancel</Button>
                </div>
              </fieldset>
            </form>
          </CardContent>
        </Card>
      ) : null}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="grid min-h-40 place-items-center"><Spinner label="Loading subscriptions" /></div>
          ) : loadFailed ? (
            <p className="p-6 text-sm text-[var(--muted-foreground)]">Subscription records and community choices could not be loaded. Use Retry before making changes.</p>
          ) : (
            <DataTable caption="Community SaaS subscriptions" columns={columns} rows={items} getRowId={(item) => item.id} emptyState={<EmptyState title="No subscriptions found" description="Add a community subscription to get started." />} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}
