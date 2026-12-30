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

function kycBadgeVariant(kycStatus?: string | null): 'success' | 'warning' | 'default' {
  const s = (kycStatus ?? '').toUpperCase();
  if (s === 'VERIFIED' || s === 'APPROVED') return 'success';
  if (s === 'PENDING' || s === 'IN_REVIEW') return 'warning';
  return 'default';
}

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
    {
      key: 'name',
      header: 'User',
      cell: (user) => (
        <div>
          <span className="block font-semibold text-[var(--foreground)]">{user.fullName || 'Unnamed user'}</span>
          <span className="block font-mono text-xs text-[var(--muted-foreground)]">usr_{user.id} · {user.email || '—'}</span>
        </div>
      ),
    },
    {
      key: 'kyc',
      header: 'KYC Status',
      cell: (user) => <Badge variant={kycBadgeVariant(user.kycStatus)}>{user.kycStatus || 'UNKNOWN'}</Badge>,
    },
    {
      key: 'status',
      header: 'Account',
      cell: (user) => <Badge variant={user.active ? 'success' : 'warning'}>{user.active ? 'Active' : 'Inactive'}</Badge>,
    },
    {
      key: 'role',
      header: 'Assigned Role',
      cell: (user) => <span className="rounded bg-[var(--mana-accent-soft)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--primary)]">{user.role || '—'}</span>,
    },
    {
      key: 'actions',
      header: 'Actions',
      cell: (user) => (
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={roleTarget?.id === user.id ? 'primary' : 'outline'} disabled={busy} onClick={() => openRoleEditor(user)}>Assign roles</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleUserStatus(user)}>{user.active ? 'Deactivate' : 'Activate'}</Button>
        </div>
      ),
    },
  ];

  const selectedRoleSet = new Set(roleInput.split(',').map((r) => r.trim().toUpperCase()).filter(Boolean));

  return (
    <div className="space-y-5">
      <PageHeader
        title="Users & Access Directory"
        description={state.status === 'ready' ? `${totalElements.toLocaleString()} platform accounts · KYC status is read-only. Showing ${filtered.length} of ${users.length} accounts on this page.` : 'Platform account directory and role administration.'}
        actions={<Button variant="outline" disabled={state.status === 'loading'} onClick={reload}>{state.status === 'error' ? 'Retry' : 'Refresh'}</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <Card>
        <CardContent className="space-y-2 p-4">
          <DirectoryControls query={query} status={status} onQuery={setQuery} onStatus={setStatus} label="Search this page" />
          <p className="text-xs text-[var(--muted-foreground)]">
            Search and status filters apply to the current server page ({PAGE_SIZE}/page). Use Previous and Next to browse other accounts.
          </p>
        </CardContent>
      </Card>

      {state.status === 'error' ? <NotificationBanner variant="error">{state.message}</NotificationBanner> : null}

      <div className={roleTarget ? 'grid gap-4 lg:grid-cols-3 lg:items-start' : ''}>
        <div className={roleTarget ? 'lg:col-span-2' : ''}>
          <Card>
            <CardContent className="p-0">
              {state.status === 'loading' ? (
                <div className="grid min-h-40 place-items-center"><Spinner label="Loading platform users" /></div>
              ) : state.status === 'error' ? (
                <p className="p-6 text-sm text-[var(--muted-foreground)]">The user directory is unavailable. Use Retry to reload it.</p>
              ) : (
                <>
                  <div className="hidden sm:block">
                    <DataTable
                      caption="Platform user directory"
                      columns={columns}
                      rows={filtered}
                      getRowId={(user) => user.id}
                      emptyState={<EmptyState title="No users found" description={users.length ? 'No users match these filters on this page.' : 'The platform user directory has no records on this page.'} />}
                    />
                  </div>
                  <div className="flex flex-col gap-3 p-4 sm:hidden">
                    {filtered.length === 0 ? (
                      <EmptyState title="No users found" description={users.length ? 'No users match these filters on this page.' : 'The platform user directory has no records on this page.'} />
                    ) : filtered.map((user) => (
                      <article key={user.id} className="mana-card-subtle flex flex-col gap-3 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-[var(--foreground)]">{user.fullName || 'Unnamed user'}</p>
                            <p className="truncate font-mono text-xs text-[var(--muted-foreground)]">usr_{user.id} · {user.email || '—'}</p>
                          </div>
                          <Badge variant={kycBadgeVariant(user.kycStatus)}>{user.kycStatus || 'UNKNOWN'}</Badge>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="rounded bg-[var(--mana-accent-soft)] px-2 py-0.5 font-mono text-[var(--primary)]">{user.role || '—'}</span>
                          <Badge variant={user.active ? 'success' : 'warning'}>{user.active ? 'Active' : 'Inactive'}</Badge>
                        </div>
                        <div className="grid grid-cols-2 gap-2 border-t border-[var(--border)] pt-2.5">
                          <Button size="sm" variant={roleTarget?.id === user.id ? 'primary' : 'outline'} disabled={busy} onClick={() => openRoleEditor(user)}>Assign roles</Button>
                          <Button size="sm" variant="outline" disabled={busy} onClick={() => void toggleUserStatus(user)}>{user.active ? 'Deactivate' : 'Activate'}</Button>
                        </div>
                      </article>
                    ))}
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          {state.status === 'ready' && totalPages > 1 ? (
            <div className="mt-4 flex items-center justify-between text-sm">
              <Button variant="outline" disabled={page <= 0} onClick={() => setPage((current) => Math.max(0, current - 1))}>Previous</Button>
              <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">Page {page + 1} of {totalPages}</span>
              <Button variant="outline" disabled={page + 1 >= totalPages} onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}>Next</Button>
            </div>
          ) : null}
        </div>

        {roleTarget ? (
          <Card className="border-2 border-[var(--primary)]/50">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                <span>Assign Platform Role</span>
                <span className="font-mono text-xs text-[var(--primary)]">usr_{roleTarget.id}</span>
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form className="space-y-4" onSubmit={(e) => void saveRoles(e)}>
                <div className="mana-card-subtle space-y-0.5 p-3">
                  <p className="text-sm font-semibold text-[var(--foreground)]">{roleTarget.fullName || 'Unnamed user'}</p>
                  <p className="font-mono text-xs text-[var(--muted-foreground)]">{roleTarget.email || '—'} · KYC: {roleTarget.kycStatus || 'UNKNOWN'} (read-only)</p>
                </div>
                <div className="space-y-1.5">
                  <span className="block text-xs font-semibold text-[var(--foreground)]">Role chips</span>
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
                </div>
                <label className="block space-y-1 text-xs font-semibold text-[var(--foreground)]">
                  Assigned roles (comma-separated)
                  <Input value={roleInput} onChange={(e) => setRoleInput(e.target.value)} placeholder="USER, COMMUNITY_ADMIN" />
                </label>
                <div className="flex justify-end gap-2 pt-1">
                  <Button type="button" variant="outline" disabled={busy} onClick={() => setRoleTarget(null)}>Cancel</Button>
                  <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save role binding'}</Button>
                </div>
              </form>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}
