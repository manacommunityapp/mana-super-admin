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
import { formatBytes, formatTimestamp, formatUptime, healthBadgeVariant } from './controlCenterModel';
import type {
  ApplicationRuntimeInfo,
  BackupHistoryRow,
  ChangeRequestRow,
  GovernanceListResponse,
  JobExecutionRow,
  PaymentOpsSummary,
  RestoreTestRow,
  TelemetryEnvelope,
} from './types';

export function JobExecutionHistoryCard() {
  const [env, setEnv] = useState<TelemetryEnvelope<GovernanceListResponse<JobExecutionRow>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setEnv(await controlCenterApi.listJobExecutions());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleRetry(job: JobExecutionRow) {
    if (!window.confirm(`Retry idempotent failed job "${job.job_name}" (#${job.id})?`)) return;
    setBusyId(job.id);
    setNotice(null);
    try {
      const res = await controlCenterApi.retryJobExecution(job.id);
      setNotice({
        variant: res.succeeded ? 'success' : 'error',
        text: `Manual retry for ${res.jobName} ${res.succeeded ? 'succeeded' : 'failed'}.`,
      });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Retry failed.' });
    } finally {
      setBusyId(null);
    }
  }

  const data = env?.data;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center justify-between gap-2">
          <span>Persisted Job Execution History</span>
          <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-2">
        {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}
        {loading ? <Spinner label="Loading job history" /> : data?.available && data.items.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b uppercase text-slate-500">
                  <th className="py-1.5 pr-3">Job</th>
                  <th className="py-1.5 pr-3">Status</th>
                  <th className="py-1.5 pr-3">Duration</th>
                  <th className="py-1.5 pr-3">Idempotent</th>
                  <th className="py-1.5 pr-3">Started</th>
                  <th className="py-1.5">Action</th>
                </tr>
              </thead>
              <tbody>
                {data.items.slice(0, 20).map((j) => (
                  <tr key={j.id} className="border-b last:border-0">
                    <td className="py-1.5 pr-3 font-mono font-medium">{j.job_name}</td>
                    <td className="py-1.5 pr-3"><Badge variant={healthBadgeVariant(j.status)}>{j.status}</Badge></td>
                    <td className="py-1.5 pr-3 font-mono">{j.duration_ms != null ? `${j.duration_ms} ms` : '—'}</td>
                    <td className="py-1.5 pr-3">{j.idempotent ? 'Yes' : 'No'}</td>
                    <td className="py-1.5 pr-3 text-slate-500">{formatTimestamp(j.started_at)}</td>
                    <td className="py-1.5">
                      {j.idempotent && j.status.toUpperCase() === 'FAILED' ? (
                        <Button size="sm" variant="outline" disabled={busyId === j.id} onClick={() => void handleRetry(j)}>
                          {busyId === j.id ? 'Retrying…' : 'Retry'}
                        </Button>
                      ) : <span className="text-slate-400">—</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-xs text-slate-500">{data?.message || env?.error || 'No job executions recorded yet.'}</p>
        )}
      </CardContent>
    </Card>
  );
}

export function GovernanceChangesView() {
  const [env, setEnv] = useState<TelemetryEnvelope<GovernanceListResponse<ChangeRequestRow>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [requestType, setRequestType] = useState('FEATURE_FLAG');
  const [targetKey, setTargetKey] = useState('');
  const [summary, setSummary] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setEnv(await controlCenterApi.listChangeRequests());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const res = await controlCenterApi.createChangeRequest({
        requestType,
        targetKey: targetKey.trim(),
        summary: summary.trim(),
      });
      setNotice({ variant: 'success', text: `Change request #${res.id} created (PENDING second-person review).` });
      setTargetKey('');
      setSummary('');
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not create change request.' });
    } finally {
      setBusy(false);
    }
  }

  async function handleReview(id: number, decision: 'APPROVED' | 'REJECTED') {
    const note = window.prompt(`Optional note for ${decision} on request #${id}:`) ?? '';
    setBusy(true);
    setNotice(null);
    try {
      await controlCenterApi.reviewChangeRequest(id, decision, note.trim() || undefined);
      setNotice({ variant: 'success', text: `Change request #${id} marked ${decision}.` });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Review failed (check two-person rule).' });
    } finally {
      setBusy(false);
    }
  }

  const items = env?.data?.items ?? [];

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading governance change requests" /></div>;

  return (
    <div className="space-y-4">
      <NotificationBanner variant="info">
        Enforces a strict <strong>two-person approval rule</strong>: the SUPER_ADMIN who submits a change request cannot approve or reject it.
      </NotificationBanner>
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center justify-between gap-2">
              <span>Change Requests ({items.length})</span>
              <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {env?.data?.available && items.length ? items.map((cr) => (
              <div key={cr.id} className="rounded-lg border border-slate-200 p-3 text-xs space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant={cr.status === 'APPROVED' ? 'success' : cr.status === 'REJECTED' ? 'danger' : 'warning'}>{cr.status}</Badge>
                    <span className="font-mono font-semibold">#{cr.id} · {cr.request_type} · {cr.target_key}</span>
                  </div>
                  {cr.status === 'PENDING' ? (
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleReview(cr.id, 'APPROVED')}>Approve</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void handleReview(cr.id, 'REJECTED')}>Reject</Button>
                    </div>
                  ) : null}
                </div>
                <p className="text-slate-700">{cr.summary}</p>
                <p className="text-[11px] text-slate-500">
                  Requested by <strong>{cr.requested_by}</strong> ({formatTimestamp(cr.requested_at)})
                  {cr.reviewed_by ? ` · Reviewed by ${cr.reviewed_by} (${formatTimestamp(cr.reviewed_at)})` : ''}
                </p>
              </div>
            )) : (
              <EmptyState title={env?.error ? 'Change requests are unavailable' : 'No change requests'} description={env?.data?.message || env?.error || 'Submit a sensitive config, flag, or deployment change request.'} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>New Change Request</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3 text-xs" onSubmit={(e) => void handleCreate(e)}>
              <label className="block space-y-1 font-medium">
                Type
                <select className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm" value={requestType} onChange={(e) => setRequestType(e.target.value)}>
                  <option value="FEATURE_FLAG">FEATURE_FLAG</option>
                  <option value="CONFIG_CHANGE">CONFIG_CHANGE</option>
                  <option value="DEPLOYMENT">DEPLOYMENT</option>
                  <option value="ROLLBACK">ROLLBACK</option>
                  <option value="RECOVERY">RECOVERY</option>
                </select>
              </label>
              <label className="block space-y-1 font-medium">
                Target Key
                <Input required placeholder="e.g. core-service@prod" value={targetKey} onChange={(e) => setTargetKey(e.target.value)} />
              </label>
              <label className="block space-y-1 font-medium">
                Summary / Justification
                <Input required placeholder="Why this change is needed" value={summary} onChange={(e) => setSummary(e.target.value)} />
              </label>
              <Button type="submit" disabled={busy || !targetKey.trim() || !summary.trim()}>Submit Request</Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

export function PaymentOpsView() {
  const [env, setEnv] = useState<TelemetryEnvelope<PaymentOpsSummary> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setEnv(await controlCenterApi.getPaymentOpsSummary());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading payment operations" /></div>;

  const summary = env?.data;
  const totalOrders = summary?.byStatusLast30Days.reduce((acc, r) => acc + Number(r.order_count || 0), 0) ?? 0;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Orders (30d)" value={summary?.available ? totalOrders.toLocaleString() : 'Unavailable'} />
        <StatCard label="Status Buckets" value={summary?.available ? summary.byStatusLast30Days.length : 'Unavailable'} />
        <StatCard label="Attention Orders" value={summary?.available ? summary.attentionOrders.length : 'Unavailable'} helper="FAILED / PENDING / REFUND_PENDING" />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span>30-Day Payment Order Breakdown</span>
            <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
          </CardTitle>
        </CardHeader>
        <CardContent>
          {summary?.available && summary.byStatusLast30Days.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b uppercase text-slate-500"><th className="py-2 pr-3">Status</th><th className="py-2 pr-3">Orders</th><th className="py-2">Total Amount (INR)</th></tr></thead>
                <tbody>
                  {summary.byStatusLast30Days.map((row) => (
                    <tr key={row.status} className="border-b last:border-0">
                      <td className="py-2 pr-3"><Badge variant={healthBadgeVariant(row.status)}>{row.status}</Badge></td>
                      <td className="py-2 pr-3 font-mono">{Number(row.order_count).toLocaleString()}</td>
                      <td className="py-2 font-mono">{Number(row.total_amount).toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState title="Payment summary unavailable" description={summary?.message || env?.error || 'No payment order rows found.'} />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Attention Orders ({summary?.attentionOrders.length ?? 0})</CardTitle></CardHeader>
        <CardContent>
          {summary?.available && summary.attentionOrders.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead><tr className="border-b uppercase text-slate-500"><th className="py-2 pr-3">Order ID</th><th className="py-2 pr-3">Reference</th><th className="py-2 pr-3">Amount</th><th className="py-2 pr-3">Status</th><th className="py-2">Created</th></tr></thead>
                <tbody>
                  {summary.attentionOrders.map((o) => (
                    <tr key={o.id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-mono">{o.id}</td>
                      <td className="py-2 pr-3 font-mono">{o.reference_type || '—'}</td>
                      <td className="py-2 pr-3 font-mono">{o.amount ?? '—'}</td>
                      <td className="py-2 pr-3"><Badge variant={healthBadgeVariant(o.status)}>{o.status}</Badge></td>
                      <td className="py-2 text-slate-500">{formatTimestamp(o.created_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-xs text-slate-500">{summary?.available ? 'No failed, pending, or refund-pending orders.' : 'Unavailable.'}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

export function AppsAndRecoveryView({ onNavigate }: { onNavigate(href: string): void }) {
  const [runtimeEnv, setRuntimeEnv] = useState<TelemetryEnvelope<ApplicationRuntimeInfo> | null>(null);
  const [backupsEnv, setBackupsEnv] = useState<TelemetryEnvelope<GovernanceListResponse<BackupHistoryRow>> | null>(null);
  const [restoresEnv, setRestoresEnv] = useState<TelemetryEnvelope<GovernanceListResponse<RestoreTestRow>> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const [rt, bk, rs] = await Promise.all([
      controlCenterApi.getApplicationRuntime(),
      controlCenterApi.listBackups(),
      controlCenterApi.listRestoreTests(),
    ]);
    setRuntimeEnv(rt);
    setBackupsEnv(bk);
    setRestoresEnv(rs);
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading runtime and backup telemetry" /></div>;

  const rt = runtimeEnv?.data;
  const backups = backupsEnv?.data;
  const restores = restoresEnv?.data;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Core Service" value={rt ? rt.version : 'Unavailable'} helper={rt ? `Commit: ${rt.commit}` : runtimeEnv?.error ?? undefined} />
        <StatCard label="Java / Profiles" value={rt ? rt.javaVersion : 'Unavailable'} helper={rt?.activeProfiles.length ? rt.activeProfiles.join(', ') : 'default'} />
        <StatCard label="Uptime" value={rt ? formatUptime(rt.uptimeSeconds) : 'Unavailable'} />
        <StatCard label="Recorded Backups" value={backups?.available ? backups.items.length : 'Unavailable'} />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
        <Button size="sm" variant="outline" onClick={() => onNavigate('/platform-ops')}>Open FinOps &amp; WORM Forensics</Button>
        <Button size="sm" variant="outline" onClick={() => onNavigate('/qa-control')}>Open CI Quality Control</Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Backup History</CardTitle></CardHeader>
          <CardContent>
            {backups?.available && backups.items.length ? backups.items.map((b) => (
              <div key={b.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs">
                <div>
                  <p className="font-mono font-semibold">{b.backup_type} · {b.target_name}</p>
                  <p className="text-slate-500">{formatBytes(b.size_bytes)} · {formatTimestamp(b.started_at)}</p>
                </div>
                <Badge variant={healthBadgeVariant(b.status)}>{b.status}</Badge>
              </div>
            )) : <EmptyState title={backupsEnv?.error ? 'Backup records are unavailable' : 'No backup records'} description={backups?.message || backupsEnv?.error || 'Backup metadata populates platform_backup_history.'} />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Restore Verification Tests</CardTitle></CardHeader>
          <CardContent>
            {restores?.available && restores.items.length ? restores.items.map((r) => (
              <div key={r.id} className="mb-2 flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs">
                <div>
                  <p className="font-mono font-semibold">{r.environment} · RTO {r.measured_rto_seconds ?? '—'}s / RPO {r.measured_rpo_seconds ?? '—'}s</p>
                  <p className="text-slate-500">Verified by {r.verified_by || '—'} · {formatTimestamp(r.tested_at)}</p>
                </div>
                <Badge variant={healthBadgeVariant(r.status)}>{r.status}</Badge>
              </div>
            )) : <EmptyState title={restoresEnv?.error ? 'Restore test records are unavailable' : 'No restore test records'} description={restores?.message || restoresEnv?.error || 'Restore drills populate platform_restore_test_history.'} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
