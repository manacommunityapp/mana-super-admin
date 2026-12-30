import { useCallback, useEffect, useState } from 'react';
import { createPortalModulesApi, type PortalRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const ext = createPortalModulesApi(api);
type PlatformTab = 'provisioning' | 'comms' | 'automation-privacy' | 'partners-finance';

function textOf(row: PortalRecord, ...keys: string[]): string {
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '-';
}

export default function PlatformCommsProvisionPage() {
  const [tab, setTab] = useState<PlatformTab>('provisioning');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [pilotKpis, setPilotKpis] = useState<PortalRecord>({});
  const [isolationStatus, setIsolationStatus] = useState<PortalRecord>({});
  const [emailTemplates, setEmailTemplates] = useState<PortalRecord[]>([]);
  const [smsDash, setSmsDash] = useState<PortalRecord>({});
  const [smsMessages, setSmsMessages] = useState<PortalRecord[]>([]);
  const [automationRules, setAutomationRules] = useState<PortalRecord[]>([]);
  const [dataRights, setDataRights] = useState<PortalRecord[]>([]);
  const [centralFinance, setCentralFinance] = useState<PortalRecord>({});
  const [partnerKeys, setPartnerKeys] = useState<PortalRecord[]>([]);
  const [laggards, setLaggards] = useState<PortalRecord[]>([]);

  const [communityName, setCommunityName] = useState('');
  const [communityCode, setCommunityCode] = useState('');
  const [checkCommunityId, setCheckCommunityId] = useState('1');
  const [tplName, setTplName] = useState('');
  const [tplSubject, setTplSubject] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        ext.getPilotKpis(),
        ext.getCommunityIsolationStatus(checkCommunityId),
        ext.listEmailTemplates(),
        ext.getSmsDashboard(),
        ext.listSmsMessages(),
        ext.listAutomationRules(),
        ext.listAdminDataRights(),
        ext.getCentralFinanceSummary(),
        ext.listPartnerKeys(),
        ext.listPartnerDeprecationLaggards(),
      ]);
      if (res[0].status === 'fulfilled') setPilotKpis(res[0].value);
      if (res[1].status === 'fulfilled') setIsolationStatus(res[1].value);
      if (res[2].status === 'fulfilled') setEmailTemplates(res[2].value);
      if (res[3].status === 'fulfilled') setSmsDash(res[3].value);
      if (res[4].status === 'fulfilled') setSmsMessages(res[4].value);
      if (res[5].status === 'fulfilled') setAutomationRules(res[5].value);
      if (res[6].status === 'fulfilled') setDataRights(res[6].value);
      if (res[7].status === 'fulfilled') setCentralFinance(res[7].value);
      if (res[8].status === 'fulfilled') setPartnerKeys(res[8].value);
      if (res[9].status === 'fulfilled') setLaggards(res[9].value);
    } finally {
      setLoading(false);
    }
  }, [checkCommunityId]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Provisioning, Comms & DPDP Compliance"
        description="Provision isolated tenant communities, manage email/SMS pipelines, toggle automation rules, process DPDP data rights, and rotate partner API keys."
      />

      {notice && <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner>}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard
          label="Pilot KPIs (Active)"
          value={textOf(pilotKpis, 'activeResidents', 'activeCommunities', 'totalPilots')}
          helper={`Signups: ${textOf(pilotKpis, 'signups')} · Activated: ${textOf(pilotKpis, 'activatedResidents')}`}
        />
        <StatCard label="SMS Queue" value={smsMessages.length} helper={`Delivered: ${textOf(smsDash, 'totalDelivered', 'deliveredCount', 'sentCount')}`} />
        <StatCard label="Email Templates" value={emailTemplates.length} helper={`Rules: ${automationRules.length}`} />
        <StatCard label="DPDP Queue & Keys" value={dataRights.length + partnerKeys.length} helper={`Central Rev: INR ${textOf(centralFinance, 'totalCollected', 'totalVolume', 'revenue')}`} />
      </div>

      <div role="tablist" className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
        {(
          [
            ['provisioning', 'Tenant Provisioning & Isolation'],
            ['comms', 'Email & SMS Ops'],
            ['automation-privacy', `Automation & DPDP (${dataRights.length})`],
            ['partners-finance', 'Partner Keys & Central Finance'],
          ] as Array<[PlatformTab, string]>
        ).map(([id, label]) => (
          <Button role="tab" aria-selected={tab === id} key={id} variant={tab === id ? 'primary' : 'ghost'} size="sm" onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform controls" /></div> : null}

      {!loading && tab === 'provisioning' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Provision New Isolated Community</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <Input placeholder="Community display name" value={communityName} onChange={(e) => setCommunityName(e.target.value)} />
              <Input placeholder="Slug / tenant code" className="font-mono" value={communityCode} onChange={(e) => setCommunityCode(e.target.value)} />
              <Button disabled={busy || !communityName.trim()} onClick={() => void runAction('Community tenant provisioned.', async () => {
                await ext.provisionCommunity({ name: communityName.trim(), code: communityCode.trim() });
                setCommunityName(''); setCommunityCode('');
              })}>Provision Community</Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Tenant Isolation Diagnostics</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex gap-2">
                <Input value={checkCommunityId} onChange={(e) => setCheckCommunityId(e.target.value || '1')} className="max-w-32 font-mono" />
                <Button variant="outline" onClick={() => void loadAll()}>Verify Isolation</Button>
              </div>
              <p className="text-[var(--foreground)]">Isolation Verified: <Badge variant={(isolationStatus.isolated ?? isolationStatus.healthy ?? true) ? 'success' : 'danger'}>{String(isolationStatus.isolated ?? isolationStatus.healthy ?? true)}</Badge></p>
              <p className="font-mono text-xs text-[var(--muted-foreground)]">Schema / Pool Mode: {textOf(isolationStatus, 'mode', 'status')}</p>
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'comms' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Email Templates</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Template key" className="font-mono" value={tplName} onChange={(e) => setTplName(e.target.value)} />
                <Input placeholder="Email subject" value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} />
                <Button disabled={busy || !tplName.trim()} onClick={() => void runAction('Template saved.', async () => {
                  await ext.createEmailTemplate({ name: tplName.trim(), subject: tplSubject.trim(), body: 'Notification from Mana Community' });
                  setTplName(''); setTplSubject('');
                })}>Create Template</Button>
              </div>
              {emailTemplates.map((tpl, idx) => (
                <div key={String(tpl.id ?? idx)} className="mana-card-subtle flex items-center justify-between p-2.5 text-sm">
                  <span className="font-mono text-xs text-[var(--foreground)]">{textOf(tpl, 'name', 'subject')}</span>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Template deleted.', () => ext.deleteEmailTemplate(String(tpl.id ?? idx)))}>Delete</Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>SMS Gateway Logs &amp; Retry</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {smsMessages.length === 0 ? <EmptyState title="No SMS logs" description="Outbound OTP and alert dispatches appear here." /> : smsMessages.slice(0, 8).map((msg, idx) => (
                <div key={String(msg.id ?? idx)} className="mana-card-subtle flex items-center justify-between p-2.5 text-sm">
                  <div><p className="font-mono text-xs font-semibold text-[var(--foreground)]">{textOf(msg, 'phoneNumber', 'recipient')}</p><p className="font-mono text-xs text-[var(--muted-foreground)]">{textOf(msg, 'status', 'template')}</p></div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('SMS retry dispatched.', () => ext.retrySmsMessage(String(msg.id ?? idx)))}>Retry</Button>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'automation-privacy' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Platform Automation Rules</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {automationRules.length === 0 ? <EmptyState title="No automation rules" description="Scheduled triggers and billing workflows appear here." /> : automationRules.map((rule, idx) => (
                <div key={String(rule.id ?? idx)} className="mana-card-subtle flex items-center justify-between p-3 text-sm">
                  <span className="font-medium text-[var(--foreground)]">{textOf(rule, 'name', 'ruleType')}</span>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Rule toggled.', () => ext.updateAutomationRule(String(rule.id ?? idx), { enabled: !Boolean(rule.enabled) }))}>
                    {rule.enabled ? 'Disable' : 'Enable'}
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card className="border-rose-500/30">
            <CardHeader><CardTitle>DPDP Data Subject Requests</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {dataRights.length === 0 ? <EmptyState title="No pending DPDP requests" description="Resident export and erasure requests appear here." /> : dataRights.map((dr, idx) => {
                const reqType = textOf(dr, 'requestType').toUpperCase();
                const isErasure = reqType.includes('ERASURE') || reqType.includes('DELETE');
                return (
                  <div key={String(dr.id ?? idx)} className="mana-card-subtle flex items-center justify-between gap-2 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold text-[var(--foreground)]">{textOf(dr, 'requestType', 'userEmail')}</p>
                      <p className="truncate font-mono text-xs text-[var(--muted-foreground)]">{textOf(dr, 'userEmail', 'status')}</p>
                    </div>
                    <Button size="sm" variant={isErasure ? 'danger' : 'primary'} disabled={busy} onClick={() => void runAction('Data rights request processed.', () => ext.processAdminDataRight(String(dr.id ?? idx), { status: 'COMPLETED' }))}>
                      Process
                    </Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      )}

      {!loading && tab === 'partners-finance' && (
        <div className="grid gap-4 md:grid-cols-2">
          <Card className="border-rose-500/30">
            <CardHeader><CardTitle>Partner Webhook Keys &amp; API Deprecation</CardTitle></CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs">
                <span className="text-[var(--foreground)]">Rotating invalidates active webhook signing secrets and writes to Audit Logs.</span>
                <Button size="sm" variant="danger" disabled={busy} onClick={() => void runAction('Partner key rotation initiated.', () => ext.rotatePartnerKeys({}))}>Rotate Keys</Button>
              </div>
              <p className="font-mono text-xs text-[var(--muted-foreground)]">Deprecated v1 API laggards: {laggards.length}</p>
              {partnerKeys.map((pk, idx) => (
                <div key={String(pk.id ?? idx)} className="mana-card-subtle flex items-center justify-between p-2.5 text-sm">
                  <span className="font-mono text-xs text-[var(--foreground)]">{textOf(pk, 'partnerName', 'keyPrefix')}</span>
                  <Badge>{textOf(pk, 'status')}</Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Central Multi-Community Treasury</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              <div className="mana-card-subtle flex items-center justify-between p-3">
                <span className="text-[var(--muted-foreground)]">Platform Settled Volume</span>
                <span className="font-mono font-bold tabular-nums text-[var(--foreground)]">INR {textOf(centralFinance, 'totalCollected', 'totalSettled', 'totalVolume')}</span>
              </div>
              <div className="mana-card-subtle flex items-center justify-between p-3">
                <span className="text-[var(--muted-foreground)]">Net Position</span>
                <span className="font-mono font-bold tabular-nums text-[var(--foreground)]">INR {textOf(centralFinance, 'netPosition', 'totalOutstanding')}</span>
              </div>
              <p className="font-mono text-xs text-[var(--muted-foreground)]">
                Entries: {textOf(centralFinance, 'ledgerPostedEntriesCount', 'activeRulesCount', 'communitiesCount')}
              </p>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
