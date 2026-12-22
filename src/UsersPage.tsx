import { useCallback, useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformUserSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';
import DirectoryControls from './DirectoryControls';

const platformApi = createPlatformAdminApi(api);
const PAGE_SIZE = 50;
export default function UsersPage() {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const loadUsers = useCallback(() => platformApi.getUsers(page, PAGE_SIZE), [page]);
  const { state, reload } = useRemoteDirectory(loadUsers);
  const users = state.status === 'ready' ? state.data.content : [];
  const totalElements = state.status === 'ready' ? state.data.totalElements : 0;
  const totalPages = state.status === 'ready' ? state.data.totalPages : 0;
  useEffect(() => {
    if (state.status === 'ready' && page > 0 && page >= state.data.totalPages) setPage(Math.max(0, state.data.totalPages - 1));
  }, [state, page]);
  const filtered = users.filter((user) => (status === 'all' || Boolean(user.active) === (status === 'active')) &&
    [user.fullName, user.email, user.role, user.kycStatus].filter(Boolean).join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const columns: DataTableColumn<PlatformUserSummary>[] = [
    { key: 'name', header: 'Name', cell: (user) => <span className="font-medium">{user.fullName || 'Unnamed user'}</span> },
    { key: 'email', header: 'Email', cell: (user) => user.email || '—' },
    { key: 'role', header: 'Role', cell: (user) => user.role || '—' },
    { key: 'kyc', header: 'KYC', cell: (user) => user.kycStatus || '—' },
    { key: 'status', header: 'Status', cell: (user) => <Badge variant={user.active ? 'success' : 'warning'}>{user.active ? 'Active' : 'Inactive'}</Badge> },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Users" description={state.status === 'ready' ? `${totalElements} platform accounts. Showing ${filtered.length} of ${users.length} accounts on this page.` : 'Platform account directory.'} actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>} />
      <DirectoryControls query={query} status={status} onQuery={setQuery} onStatus={setStatus} label="Search this page" />
      <p className="text-sm text-slate-500">Search and status filters apply to the current page. Use Previous and Next to browse other accounts.</p>
      {state.status === 'error' ? <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{state.message}</p> : null}
      <Card><CardContent className="p-0">
        {state.status === 'loading' ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform users" /></div> : state.status === 'error' ? <p className="p-6 text-sm text-slate-600">The user directory is unavailable. Use Retry to reload it.</p> : <DataTable caption="Platform user directory" columns={columns} rows={filtered} getRowId={(user) => user.id} emptyState={<EmptyState title="No users found" description={users.length ? 'No users match these filters on this page.' : 'The platform user directory has no records on this page.'} />} />}
      </CardContent></Card>
      {state.status === 'ready' && totalPages > 1 ? <div className="flex items-center justify-between">
        <Button variant="outline" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
        <span className="text-sm text-slate-500">Page {page + 1} of {totalPages}</span>
        <Button variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next</Button>
      </div> : null}
    </div>
  );
}
