import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformUserSummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DataTable, EmptyState, Input, NotificationBanner, PageHeader, Spinner, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { useRemoteDirectory } from './lib/useRemoteDirectory';
import DirectoryControls from './DirectoryControls';

const platformApi = createPlatformAdminApi(api);
const PAGE_SIZE = 50;
const COMMON_ROLES = [
  'USER',
  'MEMBER',
  'ADMIN',
  'COMMUNITY_ADMIN',
  'ESTATE_MANAGER',
  'FACILITY_MANAGER',
  'FINANCE_MGMT_ADMIN',
  'VENDOR',
  'VENDOR_ADMIN',
  'SERVICE_PROVIDER',
  'SECURITY_GUARD',
  'SPORTS_ADMIN',
  'HEALTHCARE_ADMIN',
  'EDUCATION_ADMIN',
  'HR_ADMIN',
  'SUPER_ADMIN',
];

export default function UsersPage() {
  const [page, setPage] = useState(0);
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);
  const [roleTarget, setRoleTarget] = useState<PlatformUserSummary | null>(null);
  const [roleInput, setRoleInput] = useState('');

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

  function openRoleEditor(user: PlatformUserSummary) {
    setNotice(null);
    setRoleTarget(user);
    setRoleInput(user.role || 'USER');
  }

  function toggleRoleChip(role: string) {
    const current = roleInput.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean);
    const next = current.includes(role) ? current.filter((r) => r !== role) : [...current, role];
    setRoleInput(next.join(', '));
  }

  async function saveRoles(event: FormEvent) {
    event.preventDefault();
    if (!roleTarget) return;
    const roles = roleInput.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean);
    if (roles.length === 0) {
      setNotice({ variant: 'error', text: 'Select at least one role.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await api.put(`/users/${roleTarget.id}/role`, { roles });
      setNotice({ variant: 'success', text: `Updated roles for ${roleTarget.fullName || roleTarget.email} to ${roles.join(', ')}.` });
      setRoleTarget(null);
      reload();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not update user roles.' });
    } finally {
      setBusy(false);
    }
  }

  async function toggleUserStatus(user: PlatformUserSummary) {
    setBusy(true);
    setNotice(null);
    try {
      await api.put(`/users/${user.id}/status`, {});
      setNotice({ variant: 'success', text: `${user.active ? 'Deactivated' : 'Activated'} ${user.fullName || user.email}.` });
      reload();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not update user status.' });
    } finally {
      setBusy(false);
    }
  }

  const columns: DataTableColumn<PlatformUserSummary>[] = [
    { key: 'name', header: 'Name', cell: (user) => <span className="font-medium">{user.fullName || 'Unnamed user'}</span> },
    { key: 'email', header: 'Email', cell: (user) => user.email || '—' },
    { key: 'role', header: 'Role', cell: (user) => user.role || '—' },
    { key: 'kyc', header: 'KYC', cell: (user) => user.kycStatus || '—' },
    { key: 'status', header: 'Status', cell: (user) => <Badge variant={user.active ? 'success' : 'warning'}>{user.active ? 'Active' : 'Inactive'}</Badge> },
    {
      key: 'actions',
      header: 'Actions',
      cell: (user) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy} onClick={() => openRoleEditor(user)}>Assign roles</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleUserStatus(user)}>{user.active ? 'Deactivate' : 'Activate'}</Button>
        </div>
      ),
    },
  ];

  const selectedRoleSet = new Set(roleInput.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean));

  return (
    <div className="space-y-5">
      <PageHeader title="Users" description={state.status === 'ready' ? `${totalElements} platform accounts. Showing ${filtered.length} of ${users.length} accounts on this page.` : 'Platform account directory and role administration.'} actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>} />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {roleTarget ? (
        <Card>
          <CardHeader><CardTitle>Assign Roles — {roleTarget.fullName || roleTarget.email} (#{roleTarget.id})</CardTitle></CardHeader>
          <CardContent>
            <form className="space-y-3" onSubmit={(e) => void saveRoles(e)}>
              <div className="flex flex-wrap gap-1.5">
                {COMMON_ROLES.map((role) => (
                  <Button
                    key={role}
                    type="button"
                    size="sm"
                    variant={selectedRoleSet.has(role) ? 'primary' : 'outline'}
                    onClick={() => toggleRoleChip(role)}
                  >
                    {role}
                  </Button>
                ))}
              </div>
              <label className="block space-y-1 text-xs font-medium text-slate-600">Assigned roles (comma-separated)
                <Input value={roleInput} onChange={(e) => setRoleInput(e.target.value)} placeholder="USER, COMMUNITY_ADMIN" />
              </label>
              <div className="flex gap-2">
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save roles'}</Button>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setRoleTarget(null)}>Cancel</Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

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
