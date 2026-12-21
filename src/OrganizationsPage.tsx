import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformOrganizationSummary } from '@manacommunityapp/api-sdk';
import { Badge, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
export default function OrganizationsPage() {
  const [organizations, setOrganizations] = useState<PlatformOrganizationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    platformApi.getOrganizations()
      .then((result) => { if (active) { setOrganizations(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load platform organisations.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
  const columns: DataTableColumn<PlatformOrganizationSummary>[] = [
    { key: 'name', header: 'Organisation', cell: (org) => <span className="font-medium">{org.name}</span> },
    { key: 'code', header: 'Code', cell: (org) => org.code || '—' },
    { key: 'tier', header: 'Tier', cell: (org) => org.tier || '—' },
    { key: 'status', header: 'Status', cell: (org) => <Badge variant={org.active ? 'success' : 'warning'}>{org.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Organisations" description={`${organizations.length} platform organisations.`} />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform organisations" /></div> : <DataTable caption="Platform organisation directory" columns={columns} rows={organizations} getRowId={(org) => org.id} emptyState={<EmptyState title="No organisations found" description="The platform has no organisation records." />} />}
      </CardContent></Card>
    </div>
  );
}
