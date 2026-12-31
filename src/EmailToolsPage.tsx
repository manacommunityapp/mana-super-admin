import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
type EmailTab = 'logs' | 'builder';

function asList(v: unknown): AnyRec[] {
  if (Array.isArray(v)) return v as AnyRec[];
  if (v && typeof v === 'object') {
    const obj = v as { content?: unknown; data?: unknown };
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '—';
}

export default function EmailToolsPage({ communityId }: { communityId?: number | null }) {
  const [tab, setTab] = useState<EmailTab>('logs');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [summary, setSummary] = useState<AnyRec>({});
  const [logs, setLogs] = useState<AnyRec[]>([]);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [keyword, setKeyword] = useState('');

  const [templates, setTemplates] = useState<AnyRec[]>([]);
  const [tplName, setTplName] = useState('');
  const [tplSubject, setTplSubject] = useState('');
  const [tplCategory, setTplCategory] = useState('NOTIFICATION');
  const [tplHtml, setTplHtml] = useState('<h2>Hello {{name}}</h2><p>Update from Mana Community.</p>');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({ page: '0', size: '50' });
    if (statusFilter !== 'ALL') params.set('status', statusFilter);
    if (keyword.trim()) params.set('keyword', keyword.trim());

    const [sumRes, logRes, tplRes] = await Promise.allSettled([
      api.get<AnyRec>('/admin/email/delivery-log/summary?days=7'),
      api.get<unknown>(`/admin/email/delivery-log?${params.toString()}`),
      api.get<unknown>('/email/templates'),
    ]);
    if (sumRes.status === 'fulfilled' && sumRes.value) setSummary(sumRes.value);
    if (logRes.status === 'fulfilled') setLogs(asList(logRes.value));
    if (tplRes.status === 'fulfilled') setTemplates(asList(tplRes.value));
    setLoading(false);
  }, [keyword, statusFilter]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function saveTemplate(e: FormEvent) {
    e.preventDefault();
    if (!tplName.trim() || !tplSubject.trim()) return;
    if (communityId == null) {
      setNotice({ variant: 'error', text: 'Email templates belong to a community. Sign in with an account that has one to save a template.' });
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/email/templates', {
        communityId,
        templateName: tplName.trim(),
        subject: tplSubject.trim(),
        category: tplCategory.trim() || 'NOTIFICATION',
        html: tplHtml,
        status: 'ACTIVE',
      });
      setNotice({ variant: 'success', text: `Email template "${tplName.trim()}" saved.` });
      setTplName('');
      setTplSubject('');
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not save email template.' });
    } finally {
      setBusy(false);
    }
  }

  async function deleteTemplate(id: string) {
    setBusy(true);
    setNotice(null);
    try {
      await api.delete(`/email/templates/${id}`);
      setNotice({ variant: 'success', text: 'Email template deleted.' });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not delete template.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Email Builder & Delivery Logs"
        description="Inspect email dispatch metrics and delivery logs, and author reusable HTML email templates."
        actions={<Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void loadAll()}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Sent (7d)" value={textOf(summary, 'sent', 'totalSent')} />
        <StatCard label="Failed (7d)" value={textOf(summary, 'failed', 'totalFailed')} />
        <StatCard label="Delivery Rate" value={summary.deliveryRate != null ? `${Number(summary.deliveryRate).toFixed(1)}%` : '—'} />
        <StatCard label="Builder Templates" value={String(templates.length)} />
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
        <Button size="sm" variant={tab === 'logs' ? 'primary' : 'ghost'} onClick={() => setTab('logs')}>Delivery Logs</Button>
        <Button size="sm" variant={tab === 'builder' ? 'primary' : 'ghost'} onClick={() => setTab('builder')}>HTML Template Builder</Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading email tools" /></div> : null}

      {!loading && tab === 'logs' ? (
        <div className="space-y-4">
          <Card>
            <CardContent className="flex flex-wrap items-center gap-2 p-4">
              <select
                aria-label="Filter email status"
                className="mana-select"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All statuses</option>
                <option value="SENT">SENT</option>
                <option value="FAILED">FAILED</option>
                <option value="SKIPPED">SKIPPED</option>
              </select>
              <Input placeholder="Search recipient or subject…" value={keyword} onChange={(e) => setKeyword(e.target.value)} className="max-w-xs" />
              <Button variant="outline" size="sm" onClick={() => void loadAll()}>Apply filter</Button>
            </CardContent>
          </Card>

          <Card>
            <CardContent className="divide-y divide-[var(--border)] p-0">
              {logs.length === 0 ? (
                <div className="p-6"><EmptyState title="No email delivery logs" description="Dispatched emails appear here once mail delivery runs." /></div>
              ) : logs.map((row, idx) => {
                const st = textOf(row, 'status').toUpperCase();
                return (
                  <div key={String(row.id ?? idx)} className="flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-[var(--foreground)]">{textOf(row, 'subject', 'templateType')}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">
                        {textOf(row, 'recipientEmail', 'recipient')} · {textOf(row, 'templateType')} · {textOf(row, 'sentAt', 'createdAt')}
                      </p>
                    </div>
                    <Badge variant={st === 'SENT' ? 'success' : st === 'FAILED' ? 'danger' : 'warning'}>{st}</Badge>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}

      {!loading && tab === 'builder' ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Create HTML Template</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3" onSubmit={(e) => void saveTemplate(e)}>
                <Input required placeholder="Template name" value={tplName} onChange={(e) => setTplName(e.target.value)} />
                <Input required placeholder="Subject line" value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} />
                <Input placeholder="Category (e.g. BILLING, ANNOUNCEMENT)" value={tplCategory} onChange={(e) => setTplCategory(e.target.value)} />
                <textarea
                  aria-label="HTML body"
                  rows={6}
                  className="mana-textarea font-mono text-xs"
                  value={tplHtml}
                  onChange={(e) => setTplHtml(e.target.value)}
                />
                <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save Template'}</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Saved Builder Templates ({templates.length})</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {templates.length === 0 ? (
                <EmptyState title="No builder templates" description="Create an email template to see it listed here." />
              ) : templates.map((tpl, idx) => {
                const id = String(tpl.id ?? idx);
                return (
                  <div key={id} className="mana-card-subtle flex items-center justify-between gap-2 p-3 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[var(--foreground)]">{textOf(tpl, 'templateName', 'name')}</p>
                      <p className="truncate font-mono text-xs text-[var(--muted-foreground)]">{textOf(tpl, 'subject')} · {textOf(tpl, 'category')}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void deleteTemplate(id)}>Delete</Button>
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
