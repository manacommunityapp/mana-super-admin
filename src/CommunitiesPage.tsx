import { useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DataTable, EmptyState, Input, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';
import DirectoryControls from './DirectoryControls';

const platformApi = createPlatformAdminApi(api);
const loadCommunities = () => platformApi.getCommunities();

interface EditForm {
  id: number;
  name: string;
  type: string;
  subtype: string;
  area: string;
  city: string;
  state: string;
  active: boolean;
}

export default function CommunitiesPage() {
  const { state, reload } = useRemoteDirectory(loadCommunities);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [editing, setEditing] = useState<EditForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const communities = state.status === 'ready' ? state.data : [];
  const filtered = communities.filter((community) => (status === 'all' || Boolean(community.active) === (status === 'active')) &&
    [community.name, community.type, community.subtype, community.area, community.city, community.state].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase()));

  function startEdit(c: PlatformCommunitySummary) {
    setNotice(null);
    setEditing({
      id: c.id,
      name: c.name || '',
      type: c.type || 'APARTMENT',
      subtype: c.subtype || '',
      area: c.area || '',
      city: c.city || '',
      state: c.state || '',
      active: Boolean(c.active),
    });
  }

  async function saveEdit(event: FormEvent) {
    event.preventDefault();
    if (!editing || !editing.name.trim()) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.put(`/communities/${editing.id}`, {
        id: editing.id,
        name: editing.name.trim(),
        type: editing.type.trim() || undefined,
        subtype: editing.subtype.trim() || undefined,
        area: editing.area.trim() || undefined,
        city: editing.city.trim() || undefined,
        state: editing.state.trim() || undefined,
        active: editing.active,
      });
      setNotice({ variant: 'success', text: `Community "${editing.name.trim()}" updated.` });
      setEditing(null);
      reload();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not update community.' });
    } finally {
      setBusy(false);
    }
  }

  async function deactivateCommunity(c: PlatformCommunitySummary) {
    setBusy(true);
    setNotice(null);
    try {
      await api.delete(`/communities/${c.id}`);
      setNotice({ variant: 'success', text: `Community "${c.name}" deactivated.` });
      if (editing?.id === c.id) setEditing(null);
      reload();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not deactivate community.' });
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<PlatformCommunitySummary>[] = [
    {
      key: 'name',
      header: 'Community',
      cell: (community) => (
        <div>
          <span className="block font-semibold text-[var(--foreground)]">{community.name}</span>
          <span className="block font-mono text-xs text-[var(--muted-foreground)]">comm_{community.id}</span>
        </div>
      ),
    },
    { key: 'type', header: 'Type', cell: (community) => <span className="font-mono text-xs">{[community.type, community.subtype].filter(Boolean).join(' · ') || '—'}</span> },
    { key: 'location', header: 'Location', cell: (community) => [community.area, community.city, community.state].filter(Boolean).join(', ') || '—' },
    { key: 'modules', header: 'Enabled modules', cell: (community) => <span className="font-mono tabular-nums">{community.enabledModules?.length ?? 0}</span> },
    { key: 'status', header: 'Status', cell: (community) => <Badge variant={community.active ? 'success' : 'warning'}>{community.active ? 'Active' : 'Inactive'}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      cell: (community) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => startEdit(community)}>Edit</Button>
          {community.active ? (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => void deactivateCommunity(community)}>Deactivate</Button>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Communities"
        description={state.status === 'ready' ? `${filtered.length} of ${communities.length} communities shown, including inactive records.` : 'Platform community directory and administration.'}
        actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {editing ? (
        <Card className="border-2 border-[var(--primary)]/40">
          <CardHeader><CardTitle>Edit Community #{editing.id}</CardTitle></CardHeader>
          <CardContent>
            <form className="grid gap-3 md:grid-cols-3" onSubmit={(e) => void saveEdit(e)}>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">Name
                <Input required value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">Type
                <Input value={editing.type} onChange={(e) => setEditing({ ...editing, type: e.target.value })} placeholder="APARTMENT / RWA / SCHOOL" />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">Subtype
                <Input value={editing.subtype} onChange={(e) => setEditing({ ...editing, subtype: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">Area
                <Input value={editing.area} onChange={(e) => setEditing({ ...editing, area: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">City
                <Input value={editing.city} onChange={(e) => setEditing({ ...editing, city: e.target.value })} />
              </label>
              <label className="space-y-1 text-xs font-semibold text-[var(--muted-foreground)]">State
                <Input value={editing.state} onChange={(e) => setEditing({ ...editing, state: e.target.value })} />
              </label>
              <label className="flex items-center gap-2 text-sm text-[var(--foreground)] md:col-span-3">
                <input type="checkbox" checked={editing.active} onChange={(e) => setEditing({ ...editing, active: e.target.checked })} />
                Community active
              </label>
              <div className="flex gap-2 md:col-span-3">
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save community'}</Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setEditing(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      <Card><CardContent className="p-4"><DirectoryControls query={query} status={status} onQuery={setQuery} onStatus={setStatus} label="Search communities" /></CardContent></Card>
      {state.status === 'error' ? <NotificationBanner variant="error">{state.message}</NotificationBanner> : null}
      <Card><CardContent className="p-0">
        {state.status === 'loading' ? (
          <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform communities" /></div>
        ) : state.status === 'error' ? (
          <p className="p-6 text-sm text-[var(--muted-foreground)]">The community directory is unavailable. Use Retry to reload it.</p>
        ) : (
          <DataTable
            caption="Platform community directory"
            columns={columns}
            rows={filtered}
            getRowId={(community) => community.id}
            emptyState={<EmptyState title="No communities found" description={communities.length ? 'No communities match these filters.' : 'The platform directory has no community records.'} />}
          />
        )}
      </CardContent></Card>
    </div>
  );
}
