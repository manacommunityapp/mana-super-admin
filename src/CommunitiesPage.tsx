import { useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';
import DirectoryControls from './DirectoryControls';

const platformApi = createPlatformAdminApi(api);
const loadCommunities = () => platformApi.getCommunities();
export default function CommunitiesPage() {
  const { state, reload } = useRemoteDirectory(loadCommunities);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const communities = state.status === 'ready' ? state.data : [];
  const filtered = communities.filter((community) => (status === 'all' || Boolean(community.active) === (status === 'active')) &&
    [community.name, community.type, community.subtype, community.area, community.city, community.state].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const columns: DataTableColumn<PlatformCommunitySummary>[] = [
    { key: 'name', header: 'Community', cell: (community) => <span className="font-medium">{community.name}</span> },
    { key: 'type', header: 'Type', cell: (community) => [community.type, community.subtype].filter(Boolean).join(' · ') || '—' },
    { key: 'location', header: 'Location', cell: (community) => [community.area, community.city, community.state].filter(Boolean).join(', ') || '—' },
    { key: 'modules', header: 'Enabled modules', cell: (community) => community.enabledModules?.length ?? 0 },
    { key: 'status', header: 'Status', cell: (community) => <Badge variant={community.active ? 'success' : 'warning'}>{community.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Communities" description={state.status === 'ready' ? `${filtered.length} of ${communities.length} communities shown, including inactive records.` : 'Platform community directory.'} actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>} />
      <DirectoryControls query={query} status={status} onQuery={setQuery} onStatus={setStatus} label="Search communities" />
      {state.status === 'error' ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.message}</p> : null}
      <Card><CardContent className="p-0">
        {state.status === 'loading' ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform communities" /></div> : state.status === 'error' ? <p className="p-6 text-sm text-slate-600">The community directory is unavailable. Use Retry to reload it.</p> : <DataTable caption="Platform community directory" columns={columns} rows={filtered} getRowId={(community) => community.id} emptyState={<EmptyState title="No communities found" description={communities.length ? 'No communities match these filters.' : 'The platform directory has no community records.'} />} />}
      </CardContent></Card>
    </div>
  );
}
