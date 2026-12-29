import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  Spinner,
  StatCard,
} from '@manacommunityapp/ui-kit';
import { controlCenterApi } from './controlCenterApi';
import { formatTimestamp, healthBadgeVariant } from './controlCenterModel';
import type { TelemetryEnvelope, TenantFeatureFlagDto, WebhookInboxRow } from './types';

function formatJsonValue(value: unknown): string {
  if (value === null || value === undefined) return 'Unavailable';
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value);
  return JSON.stringify(value, null, 2);
}

export function IntegrationsCenterView() {
  const [healthEnv, setHealthEnv] = useState<TelemetryEnvelope<Record<string, unknown>> | null>(null);
  const [inboxEnv, setInboxEnv] = useState<TelemetryEnvelope<WebhookInboxRow[]> | null>(null);
  const [statusFilter, setStatusFilter] = useState('FAILED');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const [h, ib] = await Promise.all([
      controlCenterApi.getIntegrationHealth(),
      controlCenterApi.listWebhookInbox(statusFilter),
    ]);
    setHealthEnv(h);
    setInboxEnv(ib);
    setLoading(false);
  }, [statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleReplay(id: number) {
    setBusy(true);
    setNotice(null);
    try {
      const res = await controlCenterApi.replayWebhook(id);
      setNotice({ variant: res.replayed ? 'success' : 'error', text: res.replayed ? `Webhook #${id} replayed.` : `Webhook #${id} could not be replayed.` });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Replay request failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleRetryBatch() {
    if (!window.confirm('Trigger an immediate retry pass over eligible FAILED webhook inbox entries?')) return;
    setBusy(true);
    setNotice(null);
    try {
      const res = await controlCenterApi.retryFailedWebhooks();
      setNotice({ variant: 'success', text: `Retry pass finished: ${res.retriedAndProcessed} webhook(s) processed.` });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Retry batch failed.' });
    } finally {
      setBusy(false);
    }
  }

  const healthEntries = healthEnv?.data ? Object.entries(healthEnv.data) : [];
  const rows = inboxEnv?.data ?? [];

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading integration health and webhook inbox" /></div>;

  return (
    <div className="space-y-4">
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Health Sections" value={healthEnv?.data ? healthEntries.length : 'Unavailable'} helper={healthEnv?.error ?? 'GET /api/v1/integrations/health'} />
        <StatCard label={`Webhooks (${statusFilter})`} value={inboxEnv?.data ? rows.length : 'Unavailable'} helper={inboxEnv?.error ?? 'Webhook inbox'} />
        <StatCard label="Retry Controls" value="SUPER_ADMIN" helper="Idempotent webhook replay" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>Integration Health Report</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleRetryBatch()}>Retry Failed Batch</Button>
              <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {healthEntries.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {healthEntries.map(([key, value]) => (
                <div key={key} className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 text-xs">
                  <p className="font-mono font-semibold text-slate-900">{key}</p>
                  <pre className="mt-1.5 max-h-48 overflow-auto whitespace-pre-wrap font-mono text-[11px] text-slate-700">
                    {formatJsonValue(value)}
                  </pre>
                </div>
              ))}
            </div>
          ) : (
            <EmptyState
              title="Integration health unavailable"
              description={healthEnv?.error || 'No integration report was returned from /api/v1/integrations/health.'}
            />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>Gateway Webhook Inbox ({rows.length})</span>
            <select
              aria-label="Webhook status filter"
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              {['FAILED', 'DEAD', 'RECEIVED', 'PROCESSED'].map((st) => <option key={st} value={st}>{st}</option>)}
            </select>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {rows.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b uppercase text-slate-500">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Provider / Event</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Received</th>
                    <th className="py-2 pr-3">Last Error</th>
                    <th className="py-2">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{row.id}</td>
                      <td className="py-2 pr-3 font-medium">{String(row.provider || '—')} <span className="font-mono text-slate-500">{String(row.eventType || '')}</span></td>
                      <td className="py-2 pr-3"><Badge variant={healthBadgeVariant(row.status)}>{String(row.status || 'UNKNOWN')}</Badge></td>
                      <td className="py-2 pr-3 text-slate-500">{formatTimestamp(row.receivedAt)}</td>
                      <td className="py-2 pr-3 text-slate-600">{String(row.lastError || '—')}</td>
                      <td className="py-2">
                        {statusFilter === 'FAILED' || statusFilter === 'DEAD' ? (
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleReplay(row.id)}>Replay</Button>
                        ) : <span className="text-slate-400">—</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title={inboxEnv?.error ? 'The webhook inbox is unavailable' : 'No webhook inbox rows'} description={inboxEnv?.error || `No ${statusFilter} webhook deliveries found.`} />
          )}
        </CardContent>
      </Card>
    </div>
  );
}

export function FeatureFlagsView() {
  const [flagsEnv, setFlagsEnv] = useState<TelemetryEnvelope<TenantFeatureFlagDto[]> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [flagKey, setFlagKey] = useState('');
  const [ringStage, setRingStage] = useState('INTERNAL_PILOT');
  const [rolloutPct, setRolloutPct] = useState(10);
  const [shadowMode, setShadowMode] = useState(true);
  const [blockRushHours, setBlockRushHours] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setFlagsEnv(await controlCenterApi.listFeatureFlags());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const key = flagKey.trim();
    if (!key) return;
    if (!window.confirm(`Update canary feature flag "${key}" to ring ${ringStage} (${rolloutPct}%)?`)) return;
    setBusy(true);
    setNotice(null);
    try {
      await controlCenterApi.configureFeatureFlag({
        flagKey: key,
        ringStage,
        rolloutBps: Math.max(0, Math.min(100, rolloutPct)) * 100,
        shadowMode,
        blockRushHours,
      });
      setNotice({ variant: 'success', text: `Flag "${key}" updated (${ringStage}, ${rolloutPct}%).` });
      setFlagKey('');
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not update feature flag.' });
    } finally {
      setBusy(false);
    }
  }

  const flags = flagsEnv?.data ?? [];

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading canary feature flags" /></div>;

  return (
    <div className="space-y-4">
      <NotificationBanner variant="info">
        Release feature flags and canary rollout rules are restricted strictly to <strong>SUPER_ADMIN</strong>. Changes apply immediately via <code>/api/v1/release/flags</code>.
      </NotificationBanner>
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Configured Canary Feature Flags ({flags.length})</span>
              <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {flags.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b uppercase text-slate-500">
                      <th className="py-2 pr-3">Flag Key</th>
                      <th className="py-2 pr-3">Ring Stage</th>
                      <th className="py-2 pr-3">Rollout</th>
                      <th className="py-2 pr-3">Shadow</th>
                      <th className="py-2 pr-3">Rush Block</th>
                      <th className="py-2">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {flags.map((f, idx) => {
                      const pct = typeof f.rolloutBps === 'number' ? (f.rolloutBps / 100).toFixed(0) : '0';
                      return (
                        <tr key={f.flagKey || idx} className="border-b last:border-0">
                          <td className="py-2 pr-3 font-mono font-semibold">{f.flagKey}</td>
                          <td className="py-2 pr-3"><Badge variant={f.autoRolledBack ? 'danger' : 'default'}>{String(f.ringStage || '—')}</Badge></td>
                          <td className="py-2 pr-3 font-mono">{pct}%</td>
                          <td className="py-2 pr-3">{f.shadowMode ? 'Yes' : 'No'}</td>
                          <td className="py-2 pr-3">{f.blockRushHours ? 'Yes' : 'No'}</td>
                          <td className="py-2">
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setFlagKey(f.flagKey);
                                setRingStage(String(f.ringStage || 'INTERNAL_PILOT'));
                                setRolloutPct(Number(pct) || 0);
                                setShadowMode(Boolean(f.shadowMode));
                                setBlockRushHours(Boolean(f.blockRushHours));
                              }}
                            >
                              Edit
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <EmptyState title={flagsEnv?.error ? 'Canary flags are unavailable' : 'No canary flags configured'} description={flagsEnv?.error || 'Create a feature flag using the panel on the right.'} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Create / Promote Flag</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3 text-xs" onSubmit={(e) => void handleSave(e)}>
              <label className="block space-y-1 font-medium">
                Flag Key
                <Input required placeholder="e.g. billing_v2_engine" value={flagKey} onChange={(e) => setFlagKey(e.target.value)} />
              </label>
              <label className="block space-y-1 font-medium">
                Ring Stage
                <select className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm" value={ringStage} onChange={(e) => setRingStage(e.target.value)}>
                  <option value="INTERNAL_PILOT">INTERNAL_PILOT</option>
                  <option value="CANARY_5">CANARY_5</option>
                  <option value="CANARY_25">CANARY_25</option>
                  <option value="GENERAL_AVAILABILITY">GENERAL_AVAILABILITY</option>
                  <option value="PAUSED">PAUSED</option>
                </select>
              </label>
              <label className="block space-y-1 font-medium">
                Rollout Percentage (0–100%)
                <Input type="number" min={0} max={100} value={rolloutPct} onChange={(e) => setRolloutPct(Number(e.target.value))} />
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={shadowMode} onChange={(e) => setShadowMode(e.target.checked)} />
                Shadow mode (compare only)
              </label>
              <label className="flex items-center gap-2 font-medium">
                <input type="checkbox" checked={blockRushHours} onChange={(e) => setBlockRushHours(e.target.checked)} />
                Block changes during rush hours
              </label>
              <Button type="submit" disabled={busy || !flagKey.trim()}>Save Flag</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
