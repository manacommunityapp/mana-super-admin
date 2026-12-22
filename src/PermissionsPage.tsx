import { useMemo, useState } from 'react';
import { createPlatformAdminApi, type MenuRolePermission } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, Input, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';

const platformApi = createPlatformAdminApi(api);
const loadPermissions = () => platformApi.getPermissions();
function Grant({ enabled }: { enabled: boolean }) { return <Badge variant={enabled ? 'success' : 'outline'}>{enabled ? 'Yes' : 'No'}</Badge>; }
export default function PermissionsPage() {
  const { state, reload } = useRemoteDirectory(loadPermissions);
  const permissions = state.status === 'ready' ? state.data : [];
  const [search, setSearch] = useState('');
  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? permissions.filter((entry) => `${entry.roleName} ${entry.menuLabel} ${entry.menuKey}`.toLowerCase().includes(query)) : permissions;
  }, [permissions, search]);
  const columns: DataTableColumn<MenuRolePermission>[] = [
    { key: 'role', header: 'Role', cell: (entry) => <span className="font-medium">{entry.roleName}</span> },
    { key: 'menu', header: 'Menu', cell: (entry) => <span title={entry.menuKey}>{entry.menuLabel}</span> },
    { key: 'view', header: 'View', cell: (entry) => <Grant enabled={entry.canView} /> },
    { key: 'add', header: 'Add', cell: (entry) => <Grant enabled={entry.canAdd} /> },
    { key: 'update', header: 'Update', cell: (entry) => <Grant enabled={entry.canUpdate} /> },
    { key: 'delete', header: 'Delete', cell: (entry) => <Grant enabled={entry.canDelete} /> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Permissions" description={state.status === 'ready' ? `${filtered.length} role-menu grants shown.` : 'Read-only role and menu permission matrix.'} actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>} />
      <label className="block max-w-md space-y-1.5 text-sm font-medium">Filter roles and menus<Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search role, menu, or key" /></label>
      {state.status === 'error' ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.message}</p> : null}
      <Card><CardContent className="p-0">
        {state.status === 'loading' ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading role permissions" /></div> : state.status === 'error' ? <p className="p-6 text-sm text-slate-600">The permission matrix is unavailable. Use Retry to reload it.</p> : <DataTable caption="Role and menu permission matrix" columns={columns} rows={filtered} getRowId={(entry) => entry.id} emptyState={<EmptyState title="No permissions found" description="No role-menu grants match this filter." />} />}
      </CardContent></Card>
    </div>
  );
}
