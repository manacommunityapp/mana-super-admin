import { useCallback, useEffect, useState } from 'react';
import { Badge, Button, Card, CardContent, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

interface BackfillJob {
  id: string;
  incidentRef?: string;
  status?: string;
  processedCount?: number;
}

interface AuditVerifyResult {
  valid?: boolean;
  checkedEvents?: number;
}

export default function PlatformResiliencePage() {
  const [finopsDelivery, setFinopsDelivery] = useState<Record<string, any>>({});
  const [finopsStorage, setFinopsStorage] = useState<Record<string, any>>({});
  const [auditVerify, setAuditVerify] = useState<AuditVerifyResult>({});
  const [jobs, setJobs] = useState<BackfillJob[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [del, sto, aud, bk] = await Promise.all([
        api.get<Record<string, any>>('/finops/delivery/summary?societyId=1').catch(() => ({})),
        api.get<Record<string, any>>('/finops/storage/summary?societyId=1').catch(() => ({})),
        api.get<AuditVerifyResult>('/forensics/audit/verify?societyId=1').catch(() => ({})),
        api.get<BackfillJob[]>('/recovery/backfill/jobs').catch(() => []),
      ]);
      setFinopsDelivery(del || {});
      setFinopsStorage(sto || {});
      setAuditVerify(aud || {});
      setJobs(Array.isArray(bk) ? bk : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  return (
    <div className="space-y-5">
      <PageHeader
        title="FinOps, Forensics & Recovery"
        description="Monitor messaging FinOps routing, storage compression audits, WORM ledger integrity, and PITR recovery jobs."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Delivery Alerts Routed" value={String(finopsDelivery.totalDispatched ?? 0)} />
        <StatCard label="Storage Audited (MB)" value={String(finopsStorage.totalMb ?? 0)} />
        <StatCard label="WORM Integrity" value={auditVerify.valid === false ? 'Mismatch' : 'Verified'} />
        <StatCard label="Backfill Jobs" value={String(jobs.length)} />
      </div>

      {loading ? <Spinner label="Loading platform resilience consoles" /> : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Forensic WORM Audit Verification</h2>
            <p className="text-sm text-slate-600">
              Verified Events: {auditVerify.checkedEvents ?? 0} · Status:{' '}
              <Badge variant={auditVerify.valid === false ? 'warning' : 'success'}>
                {auditVerify.valid === false ? 'CHECK_REQUIRED' : 'INTACT'}
              </Badge>
            </p>
          </CardContent></Card>

          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">GST Backfill &amp; Recovery Jobs ({jobs.length})</h2>
            {jobs.length === 0 ? <p className="text-sm text-slate-600">No active backfill jobs.</p> : jobs.map((j) => (
              <div key={j.id} className="flex items-center justify-between rounded border p-2.5 text-sm">
                <span>{j.incidentRef || j.id}</span>
                <Badge>{j.status || 'COMPLETED'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
