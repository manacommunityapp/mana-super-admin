import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
type DirTab = 'leaders' | 'committees';

function asList(v: unknown): AnyRec[] {
  if (Array.isArray(v)) return v as AnyRec[];
  if (v && typeof v === 'object') {
    const obj = v as { content?: unknown; data?: unknown };
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '—';
}

export default function DirectoryManagementPage() {
  const [tab, setTab] = useState<DirTab>('leaders');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [leaders, setLeaders] = useState<AnyRec[]>([]);
  const [committees, setCommittees] = useState<AnyRec[]>([]);

  const [leaderUserId, setLeaderUserId] = useState('');
  const [designation, setDesignation] = useState('');
  const [committeeName, setCommitteeName] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [contactEmail, setContactEmail] = useState('');

  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [lRes, cRes] = await Promise.allSettled([
      api.get<unknown>('/community/leaders/all'),
      api.get<unknown>('/community/committee-groups/all'),
    ]);
    if (lRes.status === 'fulfilled') setLeaders(asList(lRes.value));
    if (cRes.status === 'fulfilled') setCommittees(asList(cRes.value));
    setLoading(false);
  }, []);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function addLeader(e: FormEvent) {
    e.preventDefault();
    const uid = Number(leaderUserId);
    if (!uid || !designation.trim()) return;
    await runAction('Community leader added.', async () => {
      await api.post('/community/leaders', {
        userId: uid,
        designation: designation.trim(),
        committee: committeeName.trim() || undefined,
        contactPhone: contactPhone.trim() || undefined,
        contactEmail: contactEmail.trim() || undefined,
      });
      setLeaderUserId('');
      setDesignation('');
      setCommitteeName('');
      setContactPhone('');
      setContactEmail('');
    });
  }

  async function addCommittee(e: FormEvent) {
    e.preventDefault();
    if (!groupName.trim()) return;
    await runAction('Committee group created.', async () => {
      await api.post('/community/committee-groups', {
        name: groupName.trim(),
        description: groupDesc.trim() || undefined,
      });
      setGroupName('');
      setGroupDesc('');
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Directory & Committees"
        description="Manage society office-bearers, directory contacts, and committee groups."
        actions={<Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void loadAll()}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Office-Bearers / Leaders" value={loading ? '…' : String(leaders.length)} />
        <StatCard label="Active Leaders" value={loading ? '…' : String(leaders.filter((l) => l.isActive !== false && l.active !== false).length)} />
        <StatCard label="Committee Groups" value={loading ? '…' : String(committees.length)} />
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
        <Button size="sm" variant={tab === 'leaders' ? 'primary' : 'ghost'} onClick={() => setTab('leaders')}>Leaders &amp; Contacts</Button>
        <Button size="sm" variant={tab === 'committees' ? 'primary' : 'ghost'} onClick={() => setTab('committees')}>Committee Groups</Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading directory records" /></div> : null}

      {!loading && tab === 'leaders' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add Office-Bearer / Leader</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-5" onSubmit={(e) => void addLeader(e)}>
                <Input required type="number" placeholder="User ID" value={leaderUserId} onChange={(e) => setLeaderUserId(e.target.value)} />
                <Input required placeholder="Designation (e.g. Secretary)" value={designation} onChange={(e) => setDesignation(e.target.value)} />
                <Input placeholder="Committee (optional)" value={committeeName} onChange={(e) => setCommitteeName(e.target.value)} />
                <Input placeholder="Contact phone" value={contactPhone} onChange={(e) => setContactPhone(e.target.value)} />
                <Input placeholder="Contact email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
                <div className="md:col-span-5"><Button type="submit" disabled={busy}>Add Leader</Button></div>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {leaders.length === 0 ? (
              <Card className="md:col-span-2"><CardContent className="p-6"><EmptyState title="No leaders configured" description="Add office-bearers above to populate the society directory." /></CardContent></Card>
            ) : leaders.map((leader, idx) => {
              const id = String(leader.id ?? idx);
              const active = leader.isActive !== false && leader.active !== false;
              return (
                <Card key={id}>
                  <CardContent className="flex items-start justify-between gap-3 p-4 text-sm">
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--foreground)]">{textOf(leader, 'fullName', 'userName', 'name')} — {textOf(leader, 'designation')}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">Committee: {textOf(leader, 'committee')} · {textOf(leader, 'contactPhone', 'phone')} · {textOf(leader, 'contactEmail', 'email')}</p>
                      <Badge variant={active ? 'success' : 'warning'}>{active ? 'Active' : 'Inactive'}</Badge>
                    </div>
                    <div className="flex gap-2">
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Leader status toggled.', () => api.put(`/community/leaders/${id}/toggle-status`, {}))}>Toggle</Button>
                      <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Leader removed.', () => api.delete(`/community/leaders/${id}`))}>Remove</Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      {!loading && tab === 'committees' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Create Committee Group</CardTitle></CardHeader>
            <CardContent>
              <form className="flex flex-wrap gap-3" onSubmit={(e) => void addCommittee(e)}>
                <Input required placeholder="Committee name (e.g. Cultural Committee)" value={groupName} onChange={(e) => setGroupName(e.target.value)} className="max-w-xs" />
                <Input placeholder="Description" value={groupDesc} onChange={(e) => setGroupDesc(e.target.value)} className="max-w-sm" />
                <Button type="submit" disabled={busy}>Create Group</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {committees.length === 0 ? (
              <Card className="md:col-span-2"><CardContent className="p-6"><EmptyState title="No committee groups" description="Create a committee group to organize society office-bearers." /></CardContent></Card>
            ) : committees.map((g, idx) => {
              const id = String(g.id ?? idx);
              const active = g.isActive !== false && g.active !== false;
              return (
                <Card key={id}>
                  <CardContent className="flex items-start justify-between gap-3 p-4 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{textOf(g, 'name')}</p>
                      <p className="text-xs text-[var(--muted-foreground)]">{textOf(g, 'description')}</p>
                    </div>
                    <Badge variant={active ? 'success' : 'warning'}>{active ? 'Active' : 'Inactive'}</Badge>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
