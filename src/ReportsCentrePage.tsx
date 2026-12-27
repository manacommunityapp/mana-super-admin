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

type ListResp<T> = { available: boolean; message: string; items: T[] };
type SavedReport = { id: number; name: string; module_key: string; page_key: string; created_by: string; created_at: string };
type ScheduleRow = { id: number; saved_report_id: number; frequency: string; format: string; enabled: boolean; last_run_at?: string | null };
type ExportRow = { id: number; module_key: string; page_key: string; format: string; row_count: number; exported_by: string; exported_at: string };

export default function ReportsCentrePage({ onBack }: { onBack(): void }) {
  const [saved, setSaved] = useState<ListResp<SavedReport> | null>(null);
  const [schedules, setSchedules] = useState<ListResp<ScheduleRow> | null>(null);
  const [exportsList, setExportsList] = useState<ListResp<ExportRow> | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [name, setName] = useState('');
  const [moduleKey, setModuleKey] = useState('platform');
  const [pageKey, setPageKey] = useState('overview');

  const load = useCallback(async () => {
    setLoading(true);
    const [s, sc, ex] = await Promise.all([
      api.get<ListResp<SavedReport>>('/v1/analytics/reports/saved').catch(() => null),
      api.get<ListResp<ScheduleRow>>('/v1/analytics/reports/schedules').catch(() => null),
      api.get<ListResp<ExportRow>>('/v1/analytics/reports/exports').catch(() => null),
    ]);
    setSaved(s);
    setSchedules(sc);
    setExportsList(ex);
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

  function exportCsvUrl(mod: string, page: string) {
    const base = ((import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api').replace(/\/+$/, '');
    return `${base}/v1/analytics/reports/${encodeURIComponent(mod)}/${encodeURIComponent(page)}/export.csv`;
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

      {loading ? <Spinner label="Loading reports centre" /> : (
        <div className="grid gap-4 lg:grid-cols-3">
          <Card className="lg:col-span-2">
            <CardHeader><CardTitle>Saved Reports ({saved?.items.length ?? 0})</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {saved?.available && saved.items.length ? saved.items.map((r) => (
                <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-3 text-xs">
                  <div>
                    <p className="font-semibold">{r.name}</p>
                    <p className="font-mono text-slate-500">{r.module_key} / {r.page_key} · by {r.created_by}</p>
                  </div>
                  <a
                    href={exportCsvUrl(r.module_key, r.page_key)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1 text-xs font-medium text-emerald-800 hover:bg-emerald-50"
                  >
                    Export CSV
                  </a>
                </div>
              )) : (
                <EmptyState title="No saved reports" description={saved?.message || 'Save a report configuration to export or schedule it.'} />
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Save Report Definition</CardTitle></CardHeader>
            <CardContent>
              <form className="space-y-3 text-xs" onSubmit={(e) => void handleSave(e)}>
                <label className="block space-y-1 font-medium">
                  Report Name
                  <Input required placeholder="Monthly Platform Health" value={name} onChange={(e) => setName(e.target.value)} />
                </label>
                <label className="block space-y-1 font-medium">
                  Module Key
                  <Input required value={moduleKey} onChange={(e) => setModuleKey(e.target.value)} />
                </label>
                <label className="block space-y-1 font-medium">
                  Page Key
                  <Input required value={pageKey} onChange={(e) => setPageKey(e.target.value)} />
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
            <CardHeader><CardTitle>Recurring Schedules ({schedules?.items.length ?? 0})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {schedules?.available && schedules.items.length ? schedules.items.map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded border p-2.5">
                  <span className="font-mono">Report #{s.saved_report_id} · {s.frequency} · {s.format}</span>
                  <Badge variant={s.enabled ? 'success' : 'default'}>{s.enabled ? 'Enabled' : 'Paused'}</Badge>
                </div>
              )) : <p className="text-slate-500">{schedules?.message || 'No recurring schedules configured.'}</p>}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Export Audit History ({exportsList?.items.length ?? 0})</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-xs">
              {exportsList?.available && exportsList.items.length ? exportsList.items.map((e) => (
                <div key={e.id} className="flex items-center justify-between rounded border p-2.5">
                  <span className="font-mono">{e.module_key}/{e.page_key} ({e.format})</span>
                  <span className="text-slate-500">{e.row_count} rows · {e.exported_by}</span>
                </div>
              )) : <p className="text-slate-500">{exportsList?.message || 'No exports logged yet.'}</p>}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
