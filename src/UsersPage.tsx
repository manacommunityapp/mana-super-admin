import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformUserSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
const PAGE_SIZE = 50;
export default function UsersPage() {
  const [users, setUsers] = useState<PlatformUserSummary[]>([]);
  const [page, setPage] = useState(0);
  const [totalElements, setTotalElements] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    platformApi.getUsers(page, PAGE_SIZE)
      .then((result) => { if (active) { setUsers(result.content); setTotalElements(result.totalElements); setTotalPages(result.totalPages); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load platform users.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page]);
  const columns: DataTableColumn<PlatformUserSummary>[] = [
    { key: 'name', header: 'Name', cell: (user) => <span className="font-medium">{user.fullName || 'Unnamed user'}</span> },
    { key: 'email', header: 'Email', cell: (user) => user.email || '—' },
    { key: 'role', header: 'Role', cell: (user) => user.role || '—' },
    { key: 'kyc', header: 'KYC', cell: (user) => user.kycStatus || '—' },
    { key: 'status', header: 'Status', cell: (user) => <Badge variant={user.active ? 'success' : 'warning'}>{user.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Users" description={`${totalElements} platform accounts.`} />
      {error ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p> : null}
      <Card><CardContent className="p-0">
        {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform users" /></div> : <DataTable caption="Platform user directory" columns={columns} rows={users} getRowId={(user) => user.id} emptyState={<EmptyState title="No users found" description="The platform user directory has no records on this page." />} />}
      </CardContent></Card>
      {!loading && totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
        <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next</Button>
      </div> : null}
    </div>
  );
}
