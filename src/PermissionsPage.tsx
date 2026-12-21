import { useEffect, useMemo, useState } from 'react';
import { createPlatformAdminApi, type MenuRolePermission } from '@manacommunityapp/api-sdk';
import { Badge, Card, CardContent, DataTable, EmptyState, Input, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
function Grant({ enabled }: { enabled: boolean }) { return <Badge variant={enabled ? 'success' : 'outline'}>{enabled ? 'Yes' : 'No'}</Badge>; }
export default function PermissionsPage() {
  const [permissions, setPermissions] = useState<MenuRolePermission[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    platformApi.getPermissions()
      .then((result) => { if (active) { setPermissions(result); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the role permission matrix.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);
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
      <PageHeader title="Permissions" description={`${filtered.length} role-menu grants shown.`} />
      <label className="block max-w-md space-y-1.5 text-sm font-medium">Filter roles and menus<Input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search role, menu, or key" /></label>
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading role permissions" /></div> : <DataTable caption="Role and menu permission matrix" columns={columns} rows={filtered} getRowId={(entry) => entry.id} emptyState={<EmptyState title="No permissions found" description="No role-menu grants match this filter." />} />}
      </CardContent></Card>
    </div>
  );
}
