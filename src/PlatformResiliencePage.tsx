import { useCallback, useEffect, useState } from 'react';
import { createPlatformAdminApi } from '@manacommunityapp/api-sdk';
import type { PlatformCommunitySummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { auditVerdict, type AuditVerification } from './lib/auditVerdict';

const platformApi = createPlatformAdminApi(api);

interface BackfillJob {
  jobId: string;
  incidentRef?: string;
  status?: string;
  processedItems?: number;
}

const UNAVAILABLE = 'Unavailable';

export default function PlatformResiliencePage() {
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [communityId, setCommunityId] = useState<number | null>(null);
  // null means the reading could not be loaded; it must never look like a healthy value.
  const [delivery, setDelivery] = useState<{ totalAlerts: number } | null>(null);
  const [storage, setStorage] = useState<{ totalOriginalBytes: number } | null>(null);
  const [audit, setAudit] = useState<AuditVerification | null>(null);
  const [jobs, setJobs] = useState<BackfillJob[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    platformApi.getCommunities()
      .then((list) => {
        setCommunities(list);
        setCommunityId(list[0]?.id ?? null);
        if (list.length === 0) setLoading(false);
      })
      .catch((cause) => {
        setError(`Could not load communities, so nothing was checked. ${cause instanceof Error ? cause.message : ''}`);
        setLoading(false);
      });
  }, []);

  const load = useCallback(async (isCurrent: () => boolean = () => true) => {
    if (communityId == null) return;
    setLoading(true);
    const params = { societyId: communityId };
    const [del, sto, aud, bk] = await Promise.all([
      api.get<{ totalAlerts: number }>('/finops/delivery/summary', { params }).catch(() => null),
      api.get<{ totalOriginalBytes: number }>('/finops/storage/summary', { params }).catch(() => null),
      api.get<AuditVerification>('/forensics/audit/verify', { params }).catch(() => null),
      api.get<BackfillJob[]>('/recovery/backfill/jobs').catch(() => null),
    ]);
    if (!isCurrent()) return;
    setDelivery(del);
    setStorage(sto);
    setAudit(aud);
    setJobs(bk);
    setLoading(false);
  }, [communityId]);

  useEffect(() => {
    let current = true;
    void load(() => current);
    return () => { current = false; };
  }, [load]);

  const verdict = auditVerdict(audit);

  return (
    <div className="space-y-5">
      <PageHeader
        title="FinOps, Forensics & Recovery"
        description="Monitor messaging FinOps routing, storage compression audits, WORM ledger integrity, and PITR recovery jobs."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Community"
              className="mana-select"
              value={communityId ?? ''}
              onChange={(e) => setCommunityId(Number(e.target.value))}
            >
              {communities.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading || communityId == null}>Refresh</Button>
          </div>
        )}
      />
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform resilience consoles" /></div> : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard label="Delivery Alerts Routed" value={String(delivery?.totalAlerts ?? UNAVAILABLE)} />
            <StatCard label="Storage Audited (MB)" value={storage ? (storage.totalOriginalBytes / 1_048_576).toFixed(1) : UNAVAILABLE} />
            <StatCard label="WORM Integrity" value={verdict.label} />
            <StatCard label="Backfill Jobs" value={String(jobs?.length ?? UNAVAILABLE)} />
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card><CardContent className="space-y-2 p-5">
              <h2 className="text-sm font-bold text-[var(--foreground)]">Forensic WORM Audit Verification</h2>
              <p className="text-sm text-[var(--muted-foreground)]">
                Events checked: <span className="font-mono font-semibold text-[var(--foreground)]">{audit?.totalLocalEvents ?? UNAVAILABLE}</span> · Status:{' '}
                <Badge variant={verdict.ok ? 'success' : 'warning'}>{verdict.label}</Badge>
              </p>
              <p className="text-sm text-[var(--muted-foreground)]">{verdict.detail}</p>
            </CardContent></Card>

            <Card><CardContent className="space-y-2 p-5">
              <h2 className="text-sm font-bold text-[var(--foreground)]">GST Backfill &amp; Recovery Jobs ({jobs?.length ?? UNAVAILABLE})</h2>
              {jobs == null ? <p className="text-sm text-[var(--muted-foreground)]">Backfill jobs could not be loaded.</p>
                : jobs.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">No active backfill jobs.</p>
                : jobs.map((j) => (
                  <div key={j.jobId} className="mana-card-subtle flex items-center justify-between p-2.5 text-sm">
                    <span className="font-mono text-xs">{j.incidentRef || j.jobId} · {j.processedItems ?? 0} processed</span>
                    <Badge>{j.status || 'UNKNOWN'}</Badge>
                  </div>
                ))}
            </CardContent></Card>
          </div>
        </>
      )}
    </div>
  );
}
