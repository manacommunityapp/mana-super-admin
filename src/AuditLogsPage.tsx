import { useEffect, useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformAuditLogEntry, type PlatformAuditLogPage, type PlatformAuditLogStats } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, DataTable, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard, type DataTableColumn } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
const pageSize = 50;
type Filters = { module: string; action: string; userId: string };
const emptyStats: PlatformAuditLogStats = { eventsToday: 0, usersCreatedToday: 0, auctionEventsToday: 0, permissionChangesToday: 0, bidsToday: 0 };
const timestamp = (value: string) => { const date = new Date(value); return Number.isNaN(date.getTime()) ? value : date.toLocaleString(); };

export default function AuditLogsPage() {
  const [draft, setDraft] = useState<Filters>({ module: '', action: '', userId: '' });
  const [filters, setFilters] = useState<Filters>({ module: '', action: '', userId: '' });
  const [page, setPage] = useState<PlatformAuditLogPage | null>(null);
  const [stats, setStats] = useState(emptyStats);
  const [pageIndex, setPageIndex] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    const userId = filters.userId.trim() ? Number(filters.userId) : undefined;
    Promise.all([
      platformApi.getAuditLogs({ page: pageIndex, size: pageSize, module: filters.module.trim(), action: filters.action.trim(), userId: userId && Number.isSafeInteger(userId) && userId > 0 ? userId : undefined }),
      platformApi.getAuditLogStats(),
    ]).then(([logs, currentStats]) => { if (active) { setPage(logs); setStats(currentStats); setError(''); } })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load platform audit logs.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, pageIndex]);
  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const userId = draft.userId.trim();
    if (userId && (!Number.isSafeInteger(Number(userId)) || Number(userId) < 1)) { setError('Actor user ID must be a positive whole number.'); return; }
    setError(''); setPageIndex(0); setFilters({ module: draft.module, action: draft.action, userId });
  }
  const columns: DataTableColumn<PlatformAuditLogEntry>[] = [
    { key: 'time', header: 'Timestamp', cell: (entry) => <span className="font-mono text-xs tabular-nums text-[var(--muted-foreground)]">{timestamp(entry.createdAt)}</span> },
    { key: 'actor', header: 'Actor', cell: (entry) => <span className="font-mono text-xs">{entry.userId == null ? 'System' : `usr_${entry.userId}`}</span> },
    { key: 'action', header: 'Action', cell: (entry) => <Badge variant="primary" className="font-mono">{entry.action}</Badge> },
    { key: 'module', header: 'Module', cell: (entry) => <span className="font-mono text-xs">{entry.module}</span> },
    { key: 'entity', header: 'Entity', cell: (entry) => <span className="font-mono text-xs">{[entry.entityName, entry.entityId].filter(Boolean).join(' · ') || '—'}</span> },
    {
      key: 'details',
      header: 'Details',
      cell: (entry) => (
        <details className="max-w-xs">
          <summary className="cursor-pointer text-xs font-semibold text-[var(--primary)]">View record</summary>
          <div className="mt-2 space-y-1.5 break-words font-mono text-xs text-[var(--muted-foreground)]">
            <p><strong>IP:</strong> {entry.ipAddress || '—'}</p>
            <p><strong>Trace:</strong> {entry.correlationId || '—'}</p>
            <p><strong>Previous:</strong> {entry.oldValue || '—'}</p>
            <p><strong>Updated:</strong> {entry.newValue || '—'}</p>
          </div>
        </details>
      ),
    },
  ];
  return (
    <div className="space-y-5">
      <PageHeader title="Audit logs" description="Immutable Super Admin audit events with actor, target resource, and trace ID." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Events today" value={stats.eventsToday.toLocaleString()} />
        <StatCard label="Users created" value={stats.usersCreatedToday.toLocaleString()} />
        <StatCard label="Permission changes" value={stats.permissionChangesToday.toLocaleString()} />
        <StatCard label="Auction events" value={stats.auctionEventsToday.toLocaleString()} />
        <StatCard label="Bids" value={stats.bidsToday.toLocaleString()} />
      </div>
      <Card>
        <CardContent className="p-4">
          <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" onSubmit={applyFilters}>
            <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Module<Input value={draft.module} onChange={(event) => setDraft({ ...draft, module: event.target.value })} placeholder="Exact module" /></label>
            <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Action<Input value={draft.action} onChange={(event) => setDraft({ ...draft, action: event.target.value })} placeholder="Exact action" /></label>
            <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">Actor user ID<Input inputMode="numeric" value={draft.userId} onChange={(event) => setDraft({ ...draft, userId: event.target.value })} placeholder="Optional" /></label>
            <div className="flex items-end gap-2">
              <Button type="submit">Apply filters</Button>
              <Button type="button" variant="outline" onClick={() => { const cleared = { module: '', action: '', userId: '' }; setDraft(cleared); setFilters(cleared); setPageIndex(0); }}>Clear</Button>
            </div>
          </form>
        </CardContent>
      </Card>
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <Card>
        <CardContent className="p-0">
          {loading ? (
            <div className="grid min-h-40 place-items-center"><Spinner label="Loading audit log" /></div>
          ) : (
            <>
              <DataTable caption="Platform audit log" columns={columns} rows={page?.content ?? []} getRowId={(entry) => entry.id} emptyState={<EmptyState title="No audit events found" description="There are no records for this page and filter." />} />
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] p-4 text-sm">
                <span className="font-mono text-xs text-[var(--muted-foreground)] tabular-nums">
                  {page ? `${page.totalElements.toLocaleString()} records · page ${page.page + 1} of ${Math.max(page.totalPages, 1)}` : 'No results'}
                </span>
                <div className="flex gap-2">
                  <Button variant="outline" size="sm" disabled={!page || page.page <= 0} onClick={() => setPageIndex((value) => Math.max(0, value - 1))}>Previous</Button>
                  <Button variant="outline" size="sm" disabled={!page || page.page + 1 >= page.totalPages} onClick={() => setPageIndex((value) => value + 1)}>Next</Button>
                </div>
              </div>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
