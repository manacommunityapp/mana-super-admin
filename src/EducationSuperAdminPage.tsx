import { useCallback, useEffect, useState } from 'react';
import { createEducationApi, type EduRecord } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eduApi = createEducationApi(api);
type Tab = 'directory' | 'verifications' | 'groups' | 'modules' | 'subscriptions';

function textOf(row: EduRecord | null | undefined, ...keys: string[]): string {
  if (!row) return '—';
  for (const key of keys) {
    const v = row[key];
    if (v !== undefined && v !== null && String(v).trim() !== '') return String(v);
  }
  return '—';
}

export default function EducationSuperAdminPage() {
  const [tab, setTab] = useState<Tab>('directory');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [overview, setOverview] = useState<EduRecord>({});
  const [institutions, setInstitutions] = useState<EduRecord[]>([]);
  const [verifications, setVerifications] = useState<EduRecord[]>([]);
  const [groups, setGroups] = useState<EduRecord[]>([]);
  const [groupAnalytics, setGroupAnalytics] = useState<EduRecord | null>(null);
  const [modules, setModules] = useState<EduRecord[]>([]);
  const [subscriptions, setSubscriptions] = useState<EduRecord[]>([]);

  const [query, setQuery] = useState('');
  const [groupCode, setGroupCode] = useState('');
  const [groupName, setGroupName] = useState('');
  const [groupType, setGroupType] = useState('SCHOOL_CHAIN');
  const [groupCity, setGroupCity] = useState('');
  const [attachGroupId, setAttachGroupId] = useState('');
  const [attachInstId, setAttachInstId] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await Promise.allSettled([
        eduApi.superAdminOverview(),
        eduApi.superAdminInstitutions(query.trim() ? { q: query.trim() } : undefined),
        eduApi.superAdminVerifications(),
        eduApi.superAdminGroups(),
        eduApi.superAdminModuleCatalog(),
        eduApi.superAdminSubscriptions(),
      ]);
      if (res[0].status === 'fulfilled') setOverview(res[0].value);
      if (res[1].status === 'fulfilled') setInstitutions(res[1].value);
      if (res[2].status === 'fulfilled') setVerifications(res[2].value);
      if (res[3].status === 'fulfilled') setGroups(res[3].value);
      if (res[4].status === 'fulfilled') setModules(res[4].value);
      if (res[5].status === 'fulfilled') setSubscriptions(res[5].value);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  async function run(message: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: message });
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Request failed' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Education Super Admin & Multi-School SaaS"
        description="Govern registered schools & colleges, institution verification, education chains/trusts, platform module marketplace, and SaaS plans."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Total Institutions" value={textOf(overview, 'totalInstitutions')} helper={`Verified: ${textOf(overview, 'verifiedInstitutions')}`} />
        <StatCard label="Pending Verifications" value={textOf(overview, 'pendingVerifications')} />
        <StatCard label="Education Groups / Trusts" value={textOf(overview, 'totalGroups')} helper={`Students: ${textOf(overview, 'totalStudents')}`} />
        <StatCard label="Platform Modules" value={`${textOf(overview, 'enabledPlatformModules')} / ${textOf(overview, 'totalPlatformModules')}`} helper={`Active Subs: ${textOf(overview, 'activeSubscriptions')}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ['directory', 'Institution Directory'],
          ['verifications', 'Verification Queue'],
          ['groups', 'Education Groups & Trusts'],
          ['modules', 'Module Marketplace'],
          ['subscriptions', 'Education Subscriptions'],
        ] as Array<[Tab, string]>).map(([id, label]) => (
          <Button key={id} size="sm" variant={tab === id ? 'primary' : 'outline'} onClick={() => setTab(id)}>{label}</Button>
        ))}
      </div>

      {loading ? <div className="grid min-h-36 place-items-center"><Spinner label="Loading Education Super Admin" /></div> : null}

      {!loading && tab === 'directory' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Input placeholder="Search institutions by name, code, or city..." value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-md" />
          </div>
          {institutions.length === 0 ? <EmptyState title="No institutions found" description="Registered schools and colleges across all communities appear here." /> : (
            <div className="space-y-2">
              {institutions.map((inst, idx) => (
                <Card key={String(inst.id ?? idx)}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(inst, 'name')} <span className="text-xs text-slate-500">({textOf(inst, 'code')})</span></p>
                      <p className="text-xs text-slate-500">
                        Type: {textOf(inst, 'institution_type')} · City: {textOf(inst, 'city')} · Group: {textOf(inst, 'group_name')} · Domain: {textOf(inst, 'custom_domain')}
                      </p>
                      <p className="text-xs text-slate-500">
                        Branches: {textOf(inst, 'branch_count')} · Students: {textOf(inst, 'student_count')}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={String(inst.status) === 'VERIFIED' ? 'success' : 'warning'}>{textOf(inst, 'status')}</Badge>
                      <Badge>{textOf(inst, 'plan_code')}</Badge>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {!loading && tab === 'verifications' ? (
        verifications.length === 0 ? <EmptyState title="No verification requests" description="Institution verification submissions appear here for platform approval." /> : (
          <div className="space-y-2">
            {verifications.map((v, idx) => {
              const id = Number(v.id ?? 0);
              return (
                <Card key={String(v.id ?? idx)}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(v, 'institution_name')} ({textOf(v, 'institution_code')})</p>
                      <p className="text-xs text-slate-500">Submitted: {textOf(v, 'submitted_at')} · Notes: {textOf(v, 'notes')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge>{textOf(v, 'status')}</Badge>
                      {id > 0 && !['APPROVED', 'REJECTED'].includes(String(v.status ?? '').toUpperCase()) ? (
                        <>
                          <Button size="sm" disabled={busy} onClick={() => void run('Institution verified.', () => eduApi.superAdminReviewVerification(id, { decision: 'APPROVED' }))}>Approve</Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('Verification rejected.', () => eduApi.superAdminReviewVerification(id, { decision: 'REJECTED' }))}>Reject</Button>
                        </>
                      ) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}

      {!loading && tab === 'groups' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create Education Group / School Chain / Trust</CardTitle></CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Input placeholder="Group code (e.g. MANA-TRUST)" value={groupCode} onChange={(e) => setGroupCode(e.target.value)} />
              <Input placeholder="Group / Trust name" value={groupName} onChange={(e) => setGroupName(e.target.value)} />
              <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={groupType} onChange={(e) => setGroupType(e.target.value)}>
                <option value="SCHOOL_CHAIN">School Chain</option>
                <option value="EDUCATIONAL_TRUST">Educational Trust</option>
                <option value="UNIVERSITY_SYSTEM">University System</option>
                <option value="FRANCHISE_NETWORK">Franchise Network</option>
              </select>
              <Input placeholder="HQ City" value={groupCity} onChange={(e) => setGroupCity(e.target.value)} />
              <div className="sm:col-span-2 lg:col-span-4">
                <Button size="sm" disabled={busy || !groupCode.trim() || !groupName.trim()} onClick={() => void run('Education group created.', async () => {
                  await eduApi.superAdminCreateGroup({ code: groupCode.trim(), name: groupName.trim(), groupType, headquartersCity: groupCity.trim() || undefined });
                  setGroupCode('');
                  setGroupName('');
                  setGroupCity('');
                })}>Create Group</Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Attach Institution to Group / Trust</CardTitle></CardHeader>
            <CardContent className="flex flex-wrap gap-3">
              <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={attachGroupId} onChange={(e) => setAttachGroupId(e.target.value)}>
                <option value="">Select group</option>
                {groups.map((g) => <option key={String(g.id)} value={String(g.id)}>{textOf(g, 'name')} ({textOf(g, 'code')})</option>)}
              </select>
              <select className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm" value={attachInstId} onChange={(e) => setAttachInstId(e.target.value)}>
                <option value="">Select institution</option>
                {institutions.map((i) => <option key={String(i.id)} value={String(i.id)}>{textOf(i, 'name')} ({textOf(i, 'code')})</option>)}
              </select>
              <Button size="sm" disabled={busy || !attachGroupId || !attachInstId} onClick={() => void run('Institution attached to group.', async () => {
                await eduApi.superAdminAttachInstitution(Number(attachGroupId), Number(attachInstId));
                setAttachInstId('');
              })}>Attach Institution</Button>
            </CardContent>
          </Card>

          <div className="space-y-2">
            {groups.map((g, idx) => (
              <Card key={String(g.id ?? idx)}>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                  <div>
                    <p className="font-semibold">{textOf(g, 'name')} ({textOf(g, 'code')})</p>
                    <p className="text-xs text-slate-500">{textOf(g, 'group_type')} · HQ: {textOf(g, 'headquarters_city')} · Institutions: {textOf(g, 'institution_count')} · Students: {textOf(g, 'total_students')}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void (async () => {
                    setBusy(true);
                    try { setGroupAnalytics(await eduApi.superAdminGroupAnalytics(Number(g.id))); }
                    catch (cause) { setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Failed to load analytics' }); }
                    finally { setBusy(false); }
                  })()}>Consolidated Analytics</Button>
                </CardContent>
              </Card>
            ))}
          </div>

          {groupAnalytics ? (
            <Card>
              <CardHeader><CardTitle>Consolidated Group Analytics</CardTitle></CardHeader>
              <CardContent className="grid gap-3 sm:grid-cols-4">
                <StatCard label="Schools" value={textOf(groupAnalytics, 'institutionCount')} />
                <StatCard label="Branches" value={textOf(groupAnalytics, 'totalBranches')} />
                <StatCard label="Total Students" value={textOf(groupAnalytics, 'totalStudents')} />
                <StatCard label="Total Staff" value={textOf(groupAnalytics, 'totalStaff')} />
              </CardContent>
            </Card>
          ) : null}
        </div>
      ) : null}

      {!loading && tab === 'modules' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {modules.map((m, idx) => {
            const code = String(m.module_code ?? '');
            const enabled = Boolean(m.platform_enabled);
            return (
              <Card key={code || idx}>
                <CardContent className="space-y-2 p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{textOf(m, 'display_name', 'module_code')}</span>
                    <Badge variant={enabled ? 'success' : 'warning'}>{enabled ? 'Enabled' : 'Disabled'}</Badge>
                  </div>
                  <p className="text-xs text-slate-500">{textOf(m, 'category')} · Tier: {textOf(m, 'default_tier')}</p>
                  <p className="text-xs text-slate-600">{textOf(m, 'description')}</p>
                  <Button size="sm" variant="outline" disabled={busy || !code} onClick={() => void run(`${code} ${!enabled ? 'enabled' : 'disabled'} platform-wide.`, () => eduApi.superAdminTogglePlatformModule(code, { platformEnabled: !enabled }))}>
                    {enabled ? 'Disable Platform-Wide' : 'Enable Platform-Wide'}
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : null}

      {!loading && tab === 'subscriptions' ? (
        subscriptions.length === 0 ? <EmptyState title="No education subscriptions yet" description="Institution SaaS plans appear here." /> : (
          <div className="space-y-2">
            {subscriptions.map((s, idx) => {
              const instId = Number(s.institution_id ?? 0);
              return (
                <Card key={String(s.id ?? idx)}>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 text-sm">
                    <div>
                      <p className="font-semibold">{textOf(s, 'institution_name')} ({textOf(s, 'institution_code')})</p>
                      <p className="text-xs text-slate-500">Plan: {textOf(s, 'plan_name', 'plan_code')} · Cycle: {textOf(s, 'billing_cycle')} · Renews: {textOf(s, 'renews_on')}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="success">{textOf(s, 'status')}</Badge>
                      {instId > 0 ? (['FREE_PILOT', 'STANDARD', 'CAMPUS_PRO'] as const).map((tier) => (
                        <Button key={tier} size="sm" variant={String(s.plan_code) === tier ? 'primary' : 'outline'} disabled={busy} onClick={() => void run(`Updated institution #${instId} to ${tier}.`, () => eduApi.superAdminUpdateSubscription(instId, { planCode: tier, status: 'ACTIVE' }))}>
                          {tier}
                        </Button>
                      )) : null}
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )
      ) : null}
    </div>
  );
}
