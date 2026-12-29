import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Button, Card, CardContent, Input, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);
type ModuleDefinition = { key: string; label: string; category: string; sortOrder: number; parentModuleKey: string | null; aliases: string[] };
type ModuleCatalog = { version: string; modules: ModuleDefinition[] };
type StoredModule = { id: number; communityId: number; moduleKey: string; moduleLabel: string; isEnabled: boolean | null; sortOrder: number };

export default function PlatformSettingsPage() {
  const [catalog, setCatalog] = useState<ModuleCatalog | null>(null);
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [communityId, setCommunityId] = useState('');
  const [storedModules, setStoredModules] = useState<StoredModule[] | null>(null);
  const [storedCommunityId, setStoredCommunityId] = useState('');
  const [draftEnabled, setDraftEnabled] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [mutationError, setMutationError] = useState('');
  const [notice, setNotice] = useState('');
  const [filter, setFilter] = useState('');
  const [settingFilter, setSettingFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [error, setError] = useState('');
  const [communityError, setCommunityError] = useState('');
  const [refreshVersion, setRefreshVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([api.get<ModuleCatalog>('/community-modules/catalog'), platformApi.getCommunities()])
      .then(([moduleCatalog, communityRows]) => {
        if (!active) return;
        setCatalog(moduleCatalog);
        setCommunities(communityRows);
        setCommunityId((current) => communityRows.some((row) => String(row.id) === current) ? current : '');
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : 'Could not load module configuration.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refreshVersion]);

  useEffect(() => {
    setStoredModules(null);
    setStoredCommunityId('');
    setCommunityError('');
    if (!communityId) { setLoadingCommunity(false); return; }
    let active = true;
    setLoadingCommunity(true);
    api.get<StoredModule[]>(`/community-modules/${encodeURIComponent(communityId)}`)
      .then((rows) => { if (active) { setStoredModules(rows); setStoredCommunityId(communityId); } })
      .catch((cause: unknown) => { if (active) setCommunityError(cause instanceof Error ? cause.message : 'Could not load community module settings.'); })
      .finally(() => { if (active) setLoadingCommunity(false); });
    return () => { active = false; };
  }, [communityId, refreshVersion]);

  const selectedCommunity = communities.find((community) => String(community.id) === communityId);
  const configurationReady = storedModules !== null && storedCommunityId === communityId;
  const manageableCatalog = (catalog?.modules ?? []).filter((module) => module.key !== 'ADMIN_HUB');
  const query = filter.trim().toLowerCase();
  const matchesQuery = (module: ModuleDefinition) => [module.label, module.key, module.category, ...module.aliases].some((value) => value.toLowerCase().includes(query));
  const changedModules = manageableCatalog.filter((module) => {
    const configured = (storedModules ?? []).filter((row) => row.moduleKey === module.key || module.aliases.includes(row.moduleKey)).some((row) => row.isEnabled === true);
    return draftEnabled[module.key] !== configured;
  });
  const visibleModules = manageableCatalog.filter((module) => matchesQuery(module) && (settingFilter === 'all' || (settingFilter === 'enabled' && draftEnabled[module.key]) || (settingFilter === 'disabled' && !draftEnabled[module.key])));

  useEffect(() => {
    if (!configurationReady) return;
    const next: Record<string, boolean> = {};
    for (const definition of manageableCatalog) {
      next[definition.key] = (storedModules ?? []).some((row) => (row.moduleKey === definition.key || definition.aliases.includes(row.moduleKey)) && row.isEnabled === true);
    }
    setDraftEnabled(next);
  // Catalog and stored settings together define the initial community draft.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [configurationReady, storedModules]);

  function toggleModule(module: ModuleDefinition) {
    setDraftEnabled((current) => ({ ...current, [module.key]: !current[module.key] }));
  }

  function toggleAll() {
    const shouldEnable = manageableCatalog.some((module) => !draftEnabled[module.key]);
    setDraftEnabled(Object.fromEntries(manageableCatalog.map((module) => [module.key, shouldEnable])));
  }

  async function saveChanges() {
    if (!selectedCommunity || !configurationReady || saving || changedModules.length === 0) return;
    const target = String(selectedCommunity.id);
    if (!window.confirm(`Save ${changedModules.length} module change${changedModules.length === 1 ? '' : 's'} for ${selectedCommunity.name} (#${target})?`)) return;
    setSaving(true);
    setMutationError('');
    setNotice('');
    let saved = 0;
    const failed: string[] = [];
    for (const module of changedModules) {
      try {
        await api.put<StoredModule>(`/community-modules/${encodeURIComponent(target)}/toggle`, { moduleKey: module.key, enabled: draftEnabled[module.key] });
        saved += 1;
      } catch {
        failed.push(module.label);
      }
    }
    if (failed.length) setMutationError(`${saved} change${saved === 1 ? '' : 's'} saved. Could not update: ${failed.join(', ')}.`);
    else setNotice(`${saved} module change${saved === 1 ? '' : 's'} saved for ${selectedCommunity.name}.`);
    setStoredModules(null);
    setStoredCommunityId('');
    setRefreshVersion((value) => value + 1);
    setSaving(false);
  }

  return <div className="space-y-5 pb-6">
    <section className="rounded-2xl border border-indigo-100 bg-gradient-to-r from-white via-indigo-50/70 to-sky-50 px-5 py-4 shadow-sm sm:px-7">
      <PageHeader title="Modules & Services" description="Review the platform module catalog and configure feature access for each community." actions={<Button variant="outline" disabled={loading || loadingCommunity || saving} onClick={() => setRefreshVersion((value) => value + 1)}>↻ Refresh</Button>} />
    </section>
    {mutationError && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{mutationError}</p>}
    {notice && <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
    {loading ? <Spinner label="Loading module catalog" /> : catalog && !error && <>
      <div className="grid gap-3 sm:grid-cols-3">
        <StatCard label="Catalog version" value={catalog.version} />
        <StatCard label="Configurable modules" value={manageableCatalog.length} />
        <StatCard label="Communities" value={communities.length} />
      </div>
      <Card><CardContent className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm font-semibold text-indigo-950">Search modules<Input placeholder="Module name, key or category" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
          <label className="space-y-1 text-sm font-semibold text-indigo-950">Select community
            <select className="block h-10 w-full rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500/25" value={communityId} disabled={saving} onChange={(event) => { setCommunityId(event.target.value); setStoredModules(null); setStoredCommunityId(''); setSettingFilter('all'); setNotice(''); setMutationError(''); }}>
              <option value="">Select community</option>
              {communities.map((community) => <option key={community.id} value={community.id}>{community.name} (#{community.id})</option>)}
            </select>
          </label>
        </div>
        {communityError && <p role="alert" className="text-sm text-rose-700">{communityError}</p>}
        {!communityId && <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">Select a community to review or change its module access.</p>}
        {loadingCommunity ? <Spinner label="Loading stored community configuration" /> : configurationReady && <>
          <div className="flex flex-wrap items-end justify-between gap-3 border-t border-slate-100 pt-4">
            <div><h2 className="font-bold text-indigo-950">Feature modules{selectedCommunity ? ` for ${selectedCommunity.name}` : ''}</h2><p className="mt-1 text-xs text-slate-500">{manageableCatalog.filter((module) => draftEnabled[module.key]).length} of {manageableCatalog.length} modules enabled</p></div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="space-y-1 text-xs font-semibold text-slate-600">Show<select className="block h-9 rounded-xl border border-slate-200 bg-white px-3 text-sm" value={settingFilter} onChange={(event) => setSettingFilter(event.target.value)}><option value="all">All modules</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></label>
              <Button variant="outline" size="sm" disabled={saving || manageableCatalog.length === 0} onClick={toggleAll}>{manageableCatalog.some((module) => !draftEnabled[module.key]) ? 'Enable All' : 'Disable All'}</Button>
            </div>
          </div>
          {visibleModules.length === 0 && <p className="text-sm text-slate-500">No modules match these filters.</p>}
          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {visibleModules.map((module, index) => {
              const enabled = Boolean(draftEnabled[module.key]);
              const accents = ['indigo', 'emerald', 'sky', 'violet', 'amber', 'rose'];
              const accent = accents[index % accents.length];
              const iconClass = accent === 'indigo' ? 'bg-indigo-100 text-indigo-700' : accent === 'emerald' ? 'bg-emerald-100 text-emerald-700' : accent === 'sky' ? 'bg-sky-100 text-sky-700' : accent === 'violet' ? 'bg-violet-100 text-violet-700' : accent === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-rose-100 text-rose-700';
              return <button key={module.key} type="button" aria-pressed={enabled} onClick={() => toggleModule(module)} disabled={saving} className={`flex min-h-20 items-center gap-3 rounded-xl border p-3 text-left transition ${enabled ? 'border-indigo-200 bg-indigo-50/60 shadow-sm' : 'border-slate-200 bg-white hover:border-indigo-200 hover:bg-slate-50'}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg text-base font-extrabold ${iconClass}`}>{module.label.slice(0, 1).toUpperCase()}</span>
                <span className="min-w-0 flex-1"><span className={`block truncate text-xs font-bold ${enabled ? 'text-indigo-950' : 'text-slate-600'}`}>{module.label}</span><span className="mt-1 block text-[10px] font-bold uppercase tracking-wider text-slate-400">{module.category} · {enabled ? 'Enabled' : 'Disabled'}</span></span>
                <span className={`flex h-5 w-9 shrink-0 items-center rounded-full px-0.5 transition ${enabled ? 'justify-end bg-indigo-600' : 'justify-start bg-slate-200'}`}><span className="h-4 w-4 rounded-full bg-white shadow" /></span>
              </button>;
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
            <p className="text-xs text-slate-500">Effective access can also depend on inherited modules and permissions.</p>
            <Button disabled={saving || changedModules.length === 0} onClick={() => void saveChanges()}>{saving ? 'Saving changes…' : `Save Changes${changedModules.length ? ` (${changedModules.length})` : ''}`}</Button>
          </div>
        </>}
      </CardContent></Card>
      <Card><CardContent className="space-y-3 p-5">
        <div><h2 className="font-bold text-indigo-950">Canonical module catalog ({manageableCatalog.filter(matchesQuery).length})</h2><p className="mt-1 text-xs text-slate-500">Catalog version {catalog.version}. The admin hub stays protected from community-level changes.</p></div>
        {manageableCatalog.filter(matchesQuery).map((module) => <article key={module.key} className="rounded-xl border border-slate-100 bg-white p-3">
          <div className="flex flex-wrap items-center justify-between gap-2"><p className="text-sm font-bold text-slate-800">{module.label}</p><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-indigo-700">{module.category}</span></div>
          <p className="mt-1 font-mono text-[11px] text-slate-500">{module.key}{module.parentModuleKey ? ` · Parent: ${module.parentModuleKey}` : ''}</p>
          {module.aliases.length > 0 && <p className="mt-1 text-xs text-slate-500">Aliases: {module.aliases.join(', ')}</p>}
        </article>)}
      </CardContent></Card>
    </>}
  </div>;
}
