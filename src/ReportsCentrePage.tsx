import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  EmptyState,
  Input,
  NotificationBanner,
  PageHeader,
  Spinner,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';

type ListResp<T> = { available: boolean; message: string; items: T[] };
type SavedReport = { id: number; name: string; module_key: string; page_key: string; created_by: string; created_at: string };
type ScheduleRow = { id: number; saved_report_id: number; frequency: string; format: string; enabled: boolean; last_run_at?: string | null };
type ExportRow = { id: number; module_key: string; page_key: string; format: string; row_count: number; exported_by: string; exported_at: string };

export default function ReportsCentrePage({ onBack }: { onBack(): void }) {
  const [saved, setSaved] = useState<ListResp<SavedReport> | null>(null);
  const [schedules, setSchedules] = useState<ListResp<ScheduleRow> | null>(null);
  const [exportsList, setExportsList] = useState<ListResp<ExportRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [moduleKey, setModuleKey] = useState('platform');
  const [pageKey, setPageKey] = useState('overview');

  const load = useCallback(async () => {
    setLoading(true);
    const loads = trackLoads();
    const [s, sc, ex] = await Promise.all([
      loads.load('saved reports', api.get<ListResp<SavedReport>>('/v1/analytics/reports/saved'), null),
      loads.load('schedules', api.get<ListResp<ScheduleRow>>('/v1/analytics/reports/schedules'), null),
      loads.load('export history', api.get<ListResp<ExportRow>>('/v1/analytics/reports/exports'), null),
    ]);
    setSaved(s);
    setSchedules(sc);
    setExportsList(ex);
    setProblems(loads.problems());
    setLoading(false);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await api.post('/v1/analytics/reports/saved', {
        name: name.trim(),
        moduleKey: moduleKey.trim(),
        pageKey: pageKey.trim(),
      });
      setNotice({ variant: 'success', text: `Saved report "${name.trim()}".` });
      setName('');
      await load();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not save report.' });
    } finally {
      setBusy(false);
    }
  }

  async function exportCsv(mod: string, page: string) {
    setBusy(true);
    setNotice(null);
    try {
      const csv = await api.get<string>(`/v1/analytics/reports/${encodeURIComponent(mod)}/${encodeURIComponent(page)}/export.csv`, { raw: true, timeoutMs: 60_000 });
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `${mod}-${page}.csv`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Could not export the report.' });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports Centre"
        description="Manage saved analytics reports, recurring schedules, and formula-safe CSV export history."
        actions={(
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={onBack}>Back to Analytics Hub</Button>
            <Button size="sm" variant="outline" onClick={() => void load()}>Refresh</Button>
          </div>
        )}
      />

      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}
      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading reports centre" /></div> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Saved Reports ({countOf(problems, saved?.items.length ?? 0, 'saved reports')})</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {saved?.available && saved.items.length ? saved.items.map((r) => (
                <div key={r.id} className="mana-card-subtle flex flex-wrap items-center justify-between gap-2 p-3 text-xs">
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">{r.name}</p>
                    <p className="font-mono text-[var(--muted-foreground)]">/analytics/{r.module_key}/{r.page_key} · by {r.created_by}</p>
                  </div>
                  <Button size="sm" variant="outline" disabled={busy} onClick={() => void exportCsv(r.module_key, r.page_key)}>Export CSV</Button>
                </div>
              )) : (
                <EmptyState title={problems.failed.has('saved reports') ? 'Saved reports are not available' : 'No saved reports'} description={saved?.message || (problems.failed.has('saved reports') ? 'See the message at the top of the page.' : 'Save a report configuration to export or schedule it.')} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Save Report Definition</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3 text-xs" onSubmit={(e) => void handleSave(e)}>
                <label className="block space-y-1 font-semibold text-[var(--foreground)]">
                  Report Name
                  <Input required placeholder="Monthly Platform Health" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="block space-y-1 font-semibold text-[var(--foreground)]">
                  Module Key
                  <Input required className="font-mono" value={moduleKey} onChange={(e) => setModuleKey(e.target.value)} />
                </label>
                <label className="block space-y-1 font-semibold text-[var(--foreground)]">
                  Page Key
                  <Input required className="font-mono" value={pageKey} onChange={(e) => setPageKey(e.target.value)} />
                </label>
                <Button type="submit" disabled={busy || !name.trim()}>Save Report</Button>
              </form>
            </CardContent>
          </Card>
        </div>
      )}

      {!loading ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Recurring Schedules ({countOf(problems, schedules?.items.length ?? 0, 'schedules')})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {schedules?.available && schedules.items.length ? schedules.items.map((s) => (
                <div key={s.id} className="mana-card-subtle flex items-center justify-between p-2.5">
                  <span className="font-mono text-[var(--foreground)]">Report #{s.saved_report_id} · {s.frequency} · {s.format}</span>
                  <Badge variant={s.enabled ? 'success' : 'default'}>{s.enabled ? 'Enabled' : 'Paused'}</Badge>
                </div>
              )) : <p className="text-[var(--muted-foreground)]">{schedules?.message || (problems.failed.has('schedules') ? 'Not available.' : 'No recurring schedules configured.')}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Export Audit History ({countOf(problems, exportsList?.items.length ?? 0, 'export history')})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {exportsList?.available && exportsList.items.length ? exportsList.items.map((e) => (
                <div key={e.id} className="mana-card-subtle flex items-center justify-between p-2.5">
                  <span className="font-mono text-[var(--foreground)]">{e.module_key}/{e.page_key} ({e.format})</span>
                  <span className="font-mono text-[var(--muted-foreground)] tabular-nums">{e.row_count} rows · {e.exported_by}</span>
                </div>
              )) : <p className="text-[var(--muted-foreground)]">{exportsList?.message || (problems.failed.has('export history') ? 'Not available.' : 'No exports logged yet.')}</p>}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
