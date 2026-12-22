import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, Input, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const platformApi = createPlatformAdminApi(api);

type ModuleDefinition = {
  key: string;
  label: string;
  category: string;
  sortOrder: number;
  parentModuleKey: string | null;
  aliases: string[];
};

type ModuleCatalog = {
  version: string;
  modules: ModuleDefinition[];
};

type StoredModule = {
  id: number;
  communityId: number;
  moduleKey: string;
  moduleLabel: string;
  isEnabled: boolean | null;
  sortOrder: number;
};

export default function PlatformSettingsPage() {
  const [catalog, setCatalog] = useState<ModuleCatalog | null>(null);
  const [communities, setCommunities] = useState<PlatformCommunitySummary[]>([]);
  const [communityId, setCommunityId] = useState('');
  const [storedModules, setStoredModules] = useState<StoredModule[] | null>(null);
  const [storedCommunityId, setStoredCommunityId] = useState('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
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
        if (active) {
          setCatalog(moduleCatalog);
          setCommunities(communityRows);
          setCommunityId((current) => communityRows.some((row) => String(row.id) === current) ? current : '');
        }
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : 'Could not load module configuration.');
      })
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

  async function toggleModule(module: ModuleDefinition, enabled: boolean) {
    if (!selectedCommunity || !configurationReady || savingKey !== null) return;
    const target = String(selectedCommunity.id);
    const verb = enabled ? 'Enable' : 'Disable';
    if (!window.confirm(`${verb} ${module.label} for ${selectedCommunity.name} (#${target})? This changes module access for that community.`)) return;
    setSavingKey(module.key);
    setMutationError('');
    setNotice('');
    try {
      await api.put<StoredModule>(`/community-modules/${encodeURIComponent(target)}/toggle`, {
        moduleKey: module.key,
        enabled,
      });
      setNotice(`${module.label} ${enabled ? 'enabled' : 'disabled'} for ${selectedCommunity.name}.`);
    } catch (cause) {
      setMutationError(cause instanceof Error ? cause.message : 'Could not change the module. Refreshing configuration.');
    } finally {
      setStoredModules(null);
      setStoredCommunityId('');
      setSavingKey(null);
      setRefreshVersion((value) => value + 1);
    }
  }

  const query = filter.trim().toLowerCase();
  const catalogRows = (catalog?.modules ?? []).filter((module) => [module.label, module.key, module.category, ...module.aliases].some((value) => value.toLowerCase().includes(query)));
  const configurationRows = (storedModules ?? []).filter((module) =>
    [module.moduleLabel, module.moduleKey].some((value) => value?.toLowerCase().includes(query)) &&
    (settingFilter === 'all' || (settingFilter === 'enabled' && module.isEnabled === true) || (settingFilter === 'disabled' && module.isEnabled === false))
  );

  return <div className="space-y-5">
    <PageHeader title="Platform settings" description="Inspect module configuration and manage access for a selected community." actions={<Button variant="outline" disabled={loading || loadingCommunity || savingKey !== null} onClick={() => setRefreshVersion((value) => value + 1)}>Refresh</Button>} />
    {mutationError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{mutationError}</p>}
    {notice && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
    {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
    {loading ? <Spinner label="Loading module catalog" /> : catalog && !error && <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Catalog version" value={catalog.version} />
        <StatCard label="Defined modules" value={catalog.modules.length} />
        <StatCard label="Communities" value={communities.length} />
      </div>
      <Card><CardContent className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="space-y-1 text-sm">Search module catalog or settings<Input placeholder="Module name, key or category" value={filter} onChange={(event) => setFilter(event.target.value)} /></label>
          <label className="space-y-1 text-sm">Community
            <select className="block h-10 w-full rounded-lg border border-slate-300 bg-white px-3" value={communityId} disabled={savingKey !== null} onChange={(event) => { setCommunityId(event.target.value); setStoredModules(null); setStoredCommunityId(''); setSettingFilter('all'); setNotice(''); setMutationError(''); }}>
              <option value="">Select community</option>
              {communities.map((community) => <option key={community.id} value={community.id}>{community.name} (#{community.id})</option>)}
            </select>
          </label>
        </div>
        {communityError && <p role="alert" className="text-sm text-red-700">{communityError}</p>}
        {loadingCommunity ? <Spinner label="Loading stored community configuration" /> : configurationReady && <>
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 className="font-semibold">Stored community module settings ({configurationRows.length})</h2>
            <label className="space-y-1 text-sm">Status<select className="block h-10 rounded-lg border border-slate-300 bg-white px-3" value={settingFilter} onChange={(event) => setSettingFilter(event.target.value)}><option value="all">All settings</option><option value="enabled">Enabled</option><option value="disabled">Disabled</option></select></label>
          </div>
          {configurationRows.length === 0 && <p className="text-sm text-slate-500">No matching stored module settings.</p>}
          {configurationRows.map((module) => <div key={module.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-3">
            <div><p className="font-medium">{module.moduleLabel || module.moduleKey}</p><p className="text-sm text-slate-600">{module.moduleKey}</p></div>
            <Badge variant={module.isEnabled === true ? 'success' : module.isEnabled === false ? 'warning' : 'default'}>{module.isEnabled === true ? 'Enabled' : module.isEnabled === false ? 'Disabled' : 'Unspecified'}</Badge>
          </div>)}
          <p className="text-xs text-slate-500">These are stored configuration rows. Effective access also depends on inherited modules and permissions.</p>
        </>}
      </CardContent></Card>
      <Card><CardContent className="space-y-4 p-5">
        <h2 className="font-semibold">Canonical module catalog ({catalogRows.length})</h2>
        {catalogRows.length === 0 && <p className="text-sm text-slate-500">No matching modules.</p>}
        {catalogRows.map((module) => {
          const matching = configurationReady ? storedModules.filter((row) => row.moduleKey === module.key || module.aliases.includes(row.moduleKey)) : [];
          const enabled = matching.some((row) => row.isEnabled === true);
          return <article key={module.key} className="space-y-1 border-t border-slate-200 pt-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-medium">{module.label}</p>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="default">{module.category}</Badge>
                {configurationReady && <Badge variant={enabled ? 'success' : 'warning'}>{enabled ? 'Configured enabled' : matching.length > 0 ? 'Configured disabled' : 'Not configured'}</Badge>}
                {configurationReady && <Button size="sm" variant={enabled ? 'outline' : 'primary'} disabled={savingKey !== null || loadingCommunity} onClick={() => void toggleModule(module, !enabled)}>{savingKey === module.key ? 'Saving…' : enabled ? 'Disable' : 'Enable'}</Button>}
              </div>
            </div>
            <p className="text-sm text-slate-600">{module.key}{module.parentModuleKey ? ` · Parent: ${module.parentModuleKey}` : ''}</p>
            {module.aliases.length > 0 && <p className="text-xs text-slate-600">Aliases: {module.aliases.join(', ')}</p>}
          </article>;
        })}
      </CardContent></Card>
    </>}
  </div>;
}
