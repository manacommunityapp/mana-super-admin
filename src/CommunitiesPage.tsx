import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
export default function CommunitiesPage() {
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    platformApi.getCommunities()
      .then((result) => { if (active) { setCommunities(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the platform community directory.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const columns: DataTableColumn<PlatformCommunitySummary>[] = [
    { key: 'name', header: 'Community', cell: (community) => <span className="font-medium">{community.name}</span> },
    { key: 'type', header: 'Type', cell: (community) => [community.type, community.subtype].filter(Boolean).join(' · ') || '—' },
    { key: 'location', header: 'Location', cell: (community) => [community.area, community.city, community.state].filter(Boolean).join(', ') || '—' },
    { key: 'modules', header: 'Enabled modules', cell: (community) => community.enabledModules?.length ?? 0 },
    { key: 'status', header: 'Status', cell: (community) => <Badge variant={community.active ? 'success' : 'warning'}>{community.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Communities" description={`${communities.length} communities, including inactive records.`} />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform communities" /></div> : <DataTable caption="Platform community directory" columns={columns} rows={communities} getRowId={(community) => community.id} emptyState={<EmptyState title="No communities found" description="The platform directory has no community records." />} />}
      </CardContent></Card>
    </div>
  );
}
