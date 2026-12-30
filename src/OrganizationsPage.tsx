import { useState } from 'react';
import { createPlatformAdminApi, type PlatformOrganizationSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';
import DirectoryControls from './DirectoryControls';

const platformApi = createPlatformAdminApi(api);
const loadOrganizations = () => platformApi.getOrganizations();

export default function OrganizationsPage() {
  const { state, reload } = useRemoteDirectory(loadOrganizations);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const organizations = state.status === 'ready' ? state.data : [];
  const filtered = organizations.filter((org) => (status === 'all' || Boolean(org.active) === (status === 'active')) &&
    [org.name, org.code, org.tier].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const columns: DataTableColumn<PlatformOrganizationSummary>[] = [
    { key: 'name', header: 'Organisation', cell: (org) => <span className="font-semibold text-[var(--foreground)]">{org.name}</span> },
    { key: 'code', header: 'Code', cell: (org) => <span className="font-mono text-xs text-[var(--muted-foreground)]">{org.code || '—'}</span> },
    { key: 'tier', header: 'Tier', cell: (org) => <Badge variant="primary">{org.tier || '—'}</Badge> },
    { key: 'status', header: 'Status', cell: (org) => <Badge variant={org.active ? 'success' : 'warning'}>{org.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader
        title="Organisations"
        description={state.status === 'ready' ? `${filtered.length} of ${organizations.length} platform organisations shown.` : 'Platform organisation directory.'}
        actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>}
      />
      <Card><CardContent className="p-4"><DirectoryControls query={query} status={status} onQuery={setQuery} onStatus={setStatus} label="Search organisations" /></CardContent></Card>
      {state.status === 'error' ? <NotificationBanner variant="error">{state.message}</NotificationBanner> : null}
      <Card><CardContent className="p-0">
        {state.status === 'loading' ? (
          <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform organisations" /></div>
        ) : state.status === 'error' ? (
          <p className="p-6 text-sm text-[var(--muted-foreground)]">The organisation directory is unavailable. Use Retry to reload it.</p>
        ) : (
          <DataTable caption="Platform organisation directory" columns={columns} rows={filtered} getRowId={(org) => org.id} emptyState={<EmptyState title="No organisations found" description={organizations.length ? 'No organisations match these filters.' : 'The platform has no organisation records.'} />} />
        )}
      </CardContent></Card>
    </div>
  );
}
