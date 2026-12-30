import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
const platformApi = createPlatformAdminApi(api);
const MIGRATION_MODULES = ['RESIDENTS', 'UNITS', 'BILLING', 'HELPDESK', 'VENDORS', 'ASSETS'];

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '—';
}

export default function ClientMigrationPage() {
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [communityId, setCommunityId] = useState('');
  const [projects, setProjects] = useState<AnyRec[]>([]);
  const [selectedProject, setSelectedProject] = useState<AnyRec | null>(null);
  const [imports, setImports] = useState<AnyRec[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [sourceSystem, setSourceSystem] = useState('MyGate');
  const [targetUnits, setTargetUnits] = useState('250');
  const [selectedModules, setSelectedModules] = useState<string[]>(['RESIDENTS', 'UNITS', 'BILLING']);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    void platformApi.getCommunities().then((rows) => {
      setCommunities(rows);
      if (rows.length > 0 && !communityId) setCommunityId(String(rows[0].id));
    }).catch(() => setLoading(false));
  }, []);

  const loadProjects = useCallback(async () => {
    if (!communityId) { setLoading(false); return; }
    setLoading(true);
    try {
      const list = await api.get<AnyRec[]>(`/admin/communities/${communityId}/migration-projects`);
      const rows = Array.isArray(list) ? list : [];
      setProjects(rows);
      if (rows.length > 0) {
        setSelectedProject(rows[0]);
        const imp = await api.get<AnyRec[]>(`/admin/migration-projects/${rows[0].id}/imports`).catch(() => []);
        setImports(Array.isArray(imp) ? imp : []);
      } else {
        setSelectedProject(null);
        setImports([]);
      }
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not load migration projects.' });
    } finally {
      setLoading(false);
    }
  }, [communityId]);

  useEffect(() => { void loadProjects(); }, [loadProjects]);

  function toggleModule(mod: string) {
    setSelectedModules((prev) => prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]);
  }

  async function createProject(e: FormEvent) {
    e.preventDefault();
    if (!communityId || !sourceSystem.trim() || selectedModules.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      await api.post(`/admin/communities/${communityId}/migration-projects`, {
        sourceSystem: sourceSystem.trim(),
        targetUnitCount: Math.max(1, Number(targetUnits) || 1),
        modules: selectedModules,
        notes: notes.trim() || undefined,
      });
      setNotice({ variant: 'success', text: 'Migration project created.' });
      setNotes('');
      await loadProjects();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not create migration project.' });
    } finally {
      setBusy(false);
    }
  }

  async function markMilestoneDone(projectId: string | number, code: string) {
    setBusy(true);
    setNotice(null);
    try {
      await api.patch(`/admin/migration-projects/${projectId}/milestones/${encodeURIComponent(code)}`, {
        status: 'COMPLETED',
      });
      setNotice({ variant: 'success', text: `Milestone ${code} marked completed.` });
      await loadProjects();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Could not update milestone.' });
    } finally {
      setBusy(false);
    }
  }

  const milestones = Array.isArray(selectedProject?.milestones) ? (selectedProject.milestones as AnyRec[]) : [];
  const reconciliations = Array.isArray(selectedProject?.reconciliations) ? (selectedProject.reconciliations as AnyRec[]) : [];

  return (
    <div className="space-y-5">
      <PageHeader
        title="Client Migration Workspace"
        description="Plan society cutovers from legacy systems (MyGate, ADDA, NoBrokerHood), track milestones, reconciliations, and staged imports."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select aria-label="Community" className="mana-select" value={communityId} onChange={(e) => setCommunityId(e.target.value)}>
              {communities.map((c) => <option key={c.id} value={String(c.id)}>{c.name} (#{c.id})</option>)}
            </select>
            <Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void loadProjects()}>Refresh</Button>
          </div>
        }
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 md:grid-cols-4">
        <StatCard label="Migration Projects" value={String(projects.length)} />
        <StatCard label="Milestones" value={String(milestones.length)} />
        <StatCard label="Reconciliations" value={String(reconciliations.length)} />
        <StatCard label="Import Batches" value={String(imports.length)} />
      </div>

      <Card>
        <CardHeader><CardTitle>Start New Client Migration Project</CardTitle></CardHeader>
        <CardContent>
          <form className="space-y-3" onSubmit={(e) => void createProject(e)}>
            <div className="grid gap-3 md:grid-cols-3">
              <Input required placeholder="Source system (e.g. MyGate, ADDA)" value={sourceSystem} onChange={(e) => setSourceSystem(e.target.value)} />
              <Input required type="number" min={1} placeholder="Target unit count" value={targetUnits} onChange={(e) => setTargetUnits(e.target.value)} />
              <Input placeholder="Cutover notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="flex flex-wrap gap-2">
              {MIGRATION_MODULES.map((m) => (
                <Button key={m} type="button" size="sm" variant={selectedModules.includes(m) ? 'primary' : 'outline'} onClick={() => toggleModule(m)}>{m}</Button>
              ))}
            </div>
            <Button type="submit" disabled={busy || !communityId}>Create Migration Project</Button>
          </form>
        </CardContent>
      </Card>

      {loading ? <div className="grid min-h-32 place-items-center"><Spinner label="Loading migration projects" /></div> : null}

      {!loading && projects.length === 0 ? (
        <Card><CardContent className="p-6"><EmptyState title="No migration projects for this community" description="Create a migration project above to begin onboarding from a legacy system." /></CardContent></Card>
      ) : !loading && selectedProject ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader><CardTitle>Milestones — {textOf(selectedProject, 'sourceSystem')} ({textOf(selectedProject, 'status')})</CardTitle></CardHeader>
            <CardContent className="space-y-2.5">
              {milestones.length === 0 ? <p className="text-sm text-[var(--muted-foreground)]">No milestones generated.</p> : milestones.map((m, idx) => {
                const code = textOf(m, 'code');
                const done = textOf(m, 'status').toUpperCase() === 'COMPLETED';
                return (
                  <div
                    key={code + idx}
                    className={`flex items-center justify-between gap-2 rounded-lg border p-3 text-sm ${
                      done ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-amber-500/30 bg-amber-500/10'
                    }`}
                  >
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{textOf(m, 'title', 'code')}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">{code} · {textOf(m, 'status')}</p>
                    </div>
                    {!done ? <Button size="sm" variant="outline" disabled={busy} onClick={() => void markMilestoneDone(String(selectedProject.id), code)}>Mark Done</Button> : <Badge variant="success">COMPLETED</Badge>}
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Reconciliations &amp; Staged Imports</CardTitle></CardHeader>
            <CardContent className="space-y-2.5 text-sm">
              {reconciliations.map((r, idx) => (
                <div key={'rec-' + idx} className="mana-card-subtle flex items-center justify-between gap-2 p-3">
                  <div>
                    <p className="font-semibold text-[var(--foreground)]">{textOf(r, 'moduleKey')} ({textOf(r, 'targetRows')}/{textOf(r, 'sourceRows')} rows)</p>
                    <p className="font-mono text-xs text-[var(--muted-foreground)]">Evidence: {textOf(r, 'evidenceReference')}</p>
                  </div>
                  <Badge variant={textOf(r, 'status') === 'APPROVED' ? 'success' : 'warning'}>{textOf(r, 'status')}</Badge>
                </div>
              ))}
              {imports.map((imp, idx) => (
                <div key={'imp-' + idx} className="mana-card-subtle flex items-center justify-between gap-2 p-3">
                  <span className="font-mono text-xs">{textOf(imp, 'fileName')} ({textOf(imp, 'validRows')}/{textOf(imp, 'rowCount')} valid)</span>
                  <Badge>{textOf(imp, 'status')}</Badge>
                </div>
              ))}
              {reconciliations.length === 0 && imports.length === 0 ? <p className="text-[var(--muted-foreground)]">No reconciliations or CSV import batches staged yet.</p> : null}
            </CardContent>
          </Card>
        </div>
      ) : null}
    </div>
  );
}
