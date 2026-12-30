import { useEffect, useState } from 'react';
import { createPlatformAdminApi, type PlatformCommunitySummary } from '@manacommunityapp/api-sdk';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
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
  const protectedAdminHub = (catalog?.modules ?? []).find((module) => module.key === 'ADMIN_HUB');
  const query = filter.trim().toLowerCase();
  const matchesQuery = (module: ModuleDefinition) => [module.label, module.key, module.category, ...module.aliases].some((value) => value.toLowerCase().includes(query));
  const isPersistedEnabled = (module: ModuleDefinition) =>
    (storedModules ?? []).filter((row) => row.moduleKey === module.key || module.aliases.includes(row.moduleKey)).some((row) => row.isEnabled === true);
  const changedModules = manageableCatalog.filter((module) => draftEnabled[module.key] !== isPersistedEnabled(module));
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

  function discardDraft() {
    const next: Record<string, boolean> = {};
    for (const definition of manageableCatalog) {
      next[definition.key] = isPersistedEnabled(definition);
    }
    setDraftEnabled(next);
  }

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

  return (
    <div className="space-y-5 pb-6">
      <PageHeader
        title="Module Settings"
        description="Configure module entitlements per community. Draft changes are staged locally until saved."
        eyebrow={catalog ? `Catalog v${catalog.version} · ${manageableCatalog.length} configurable modules` : 'Platform module catalog'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {configurationReady ? (
              <>
                <Button variant="outline" size="sm" disabled={saving || manageableCatalog.length === 0} onClick={toggleAll}>
                  {manageableCatalog.some((module) => !draftEnabled[module.key]) ? 'Enable All' : 'Disable All'}
                </Button>
                <Button size="sm" disabled={saving || changedModules.length === 0} onClick={() => void saveChanges()}>
                  {saving ? 'Saving changes…' : `Save Changes${changedModules.length ? ` (${changedModules.length})` : ''}`}
                </Button>
              </>
            ) : null}
            <Button variant="outline" size="sm" disabled={loading || loadingCommunity || saving} onClick={() => setRefreshVersion((value) => value + 1)}>
              ↻ Refresh
            </Button>
          </div>
        }
      />

      {mutationError ? <NotificationBanner variant="error" onDismiss={() => setMutationError('')}>{mutationError}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success" onDismiss={() => setNotice('')}>{notice}</NotificationBanner> : null}
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}

      {configurationReady && changedModules.length > 0 ? (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm">
          <div>
            <p className="font-semibold text-[var(--foreground)]">
              Unsaved draft: {changedModules.length} module change{changedModules.length === 1 ? '' : 's'} pending
            </p>
            <p className="text-xs text-[var(--muted-foreground)]">
              Persisted server state for {selectedCommunity?.name} remains unchanged until you save.
            </p>
          </div>
          <Button size="sm" variant="outline" disabled={saving} onClick={discardDraft}>
            Discard draft
          </Button>
        </div>
      ) : null}

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading module catalog" /></div> : catalog && !error ? (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard label="Catalog version" value={catalog.version} />
            <StatCard label="Configurable modules" value={manageableCatalog.length} />
            <StatCard label="Communities" value={communities.length} />
          </div>

          <Card>
            <CardContent className="space-y-4 p-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="space-y-1 text-sm font-semibold text-[var(--foreground)]">
                  Select community
                  <select
                    className="mana-select mt-1 block w-full"
                    value={communityId}
                    disabled={saving}
                    onChange={(event) => {
                      setCommunityId(event.target.value);
                      setStoredModules(null);
                      setStoredCommunityId('');
                      setSettingFilter('all');
                      setNotice('');
                      setMutationError('');
                    }}
                  >
                    <option value="">Select community</option>
                    {communities.map((community) => <option key={community.id} value={community.id}>{community.name} (#{community.id})</option>)}
                  </select>
                </label>
                <label className="space-y-1 text-sm font-semibold text-[var(--foreground)]">
                  Search modules
                  <Input className="mt-1" placeholder="Module name, key or category" value={filter} onChange={(event) => setFilter(event.target.value)} />
                </label>
              </div>

              {communityError ? <NotificationBanner variant="error">{communityError}</NotificationBanner> : null}
              {!communityId ? (
                <p className="rounded-xl border border-[var(--border)] bg-[var(--mana-bg-subtle)] p-4 text-sm text-[var(--muted-foreground)]">
                  Select a community to review or change its module entitlements.
                </p>
              ) : null}

              {loadingCommunity ? <div className="grid min-h-32 place-items-center"><Spinner label="Loading stored community configuration" /></div> : configurationReady ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
                    <div>
                      <h2 className="text-sm font-bold text-[var(--foreground)]">Feature modules{selectedCommunity ? ` — ${selectedCommunity.name}` : ''}</h2>
                      <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
                        {manageableCatalog.filter((module) => draftEnabled[module.key]).length} of {manageableCatalog.length} configurable modules enabled
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {(['all', 'enabled', 'disabled'] as const).map((opt) => (
                        <Button
                          key={opt}
                          size="sm"
                          variant={settingFilter === opt ? 'primary' : 'outline'}
                          onClick={() => setSettingFilter(opt)}
                        >
                          {opt === 'all'
                            ? `All (${manageableCatalog.length})`
                            : opt === 'enabled'
                              ? `Enabled (${manageableCatalog.filter((m) => draftEnabled[m.key]).length})`
                              : `Disabled (${manageableCatalog.filter((m) => !draftEnabled[m.key]).length})`}
                        </Button>
                      ))}
                    </div>
                  </div>

                  {visibleModules.length === 0 && !protectedAdminHub ? (
                    <p className="text-sm text-[var(--muted-foreground)]">No modules match these filters.</p>
                  ) : null}

                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {protectedAdminHub && settingFilter !== 'disabled' && matchesQuery(protectedAdminHub) ? (
                      <article className="flex flex-col justify-between gap-3 rounded-xl border border-[var(--border)] bg-[var(--mana-bg-subtle)] p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-[var(--foreground)]">{protectedAdminHub.label}</span>
                              <Badge variant="primary">Protected</Badge>
                            </div>
                            <span className="block font-mono text-xs text-[var(--muted-foreground)]">{protectedAdminHub.key} · {protectedAdminHub.category}</span>
                          </div>
                          <button
                            type="button"
                            role="switch"
                            aria-checked="true"
                            aria-disabled="true"
                            disabled
                            aria-label={`${protectedAdminHub.label} is locked enabled`}
                            className="flex h-6 w-11 shrink-0 cursor-not-allowed items-center justify-end rounded-full bg-[var(--primary)]/50 p-0.5"
                          >
                            <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                          </button>
                        </div>
                        <p className="text-xs text-[var(--muted-foreground)]">Required for community administration. Protected from community-level disable.</p>
                      </article>
                    ) : null}

                    {visibleModules.map((module) => {
                      const enabled = Boolean(draftEnabled[module.key]);
                      const isDirty = enabled !== isPersistedEnabled(module);
                      return (
                        <button
                          key={module.key}
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          onClick={() => toggleModule(module)}
                          disabled={saving}
                          className={`flex flex-col justify-between gap-3 rounded-xl border p-4 text-left transition-colors ${
                            isDirty
                              ? 'border-2 border-[var(--primary)] bg-[var(--mana-accent-soft)]/50 shadow-xs'
                              : 'border-[var(--border)] bg-[var(--card)] hover:border-[var(--mana-border-hover)] hover:bg-[var(--mana-bg-subtle)]'
                          }`}
                        >
                          <div className="flex w-full items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="truncate text-sm font-semibold text-[var(--foreground)]">{module.label}</span>
                                {isDirty ? (
                                  <Badge variant="warning">{enabled ? 'Draft: Enable' : 'Draft: Disable'}</Badge>
                                ) : (
                                  <Badge variant={enabled ? 'success' : 'default'}>{enabled ? 'Enabled' : 'Disabled'}</Badge>
                                )}
                              </div>
                              <span className="block truncate font-mono text-xs text-[var(--muted-foreground)]">
                                {module.key} · {module.category}
                              </span>
                            </div>
                            <span
                              aria-hidden="true"
                              className={`flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                                enabled ? 'justify-end bg-[#4F46E5]' : 'justify-start bg-slate-300 dark:bg-slate-600'
                              }`}
                            >
                              <span className="h-5 w-5 rounded-full bg-white shadow-xs" />
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-3">
                    <p className="text-xs text-[var(--muted-foreground)]">Effective access can also depend on inherited modules and permissions.</p>
                    <Button disabled={saving || changedModules.length === 0} onClick={() => void saveChanges()}>
                      {saving ? 'Saving changes…' : `Save Changes${changedModules.length ? ` (${changedModules.length})` : ''}`}
                    </Button>
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardContent className="space-y-3 p-5">
              <div>
                <h2 className="text-sm font-bold text-[var(--foreground)]">Canonical module catalog ({manageableCatalog.filter(matchesQuery).length})</h2>
                <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">Catalog version {catalog.version}. The admin hub stays protected from community-level changes.</p>
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {manageableCatalog.filter(matchesQuery).map((module) => (
                  <article key={module.key} className="mana-card-subtle p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-[var(--foreground)]">{module.label}</p>
                      <Badge variant="primary">{module.category}</Badge>
                    </div>
                    <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">
                      {module.key}{module.parentModuleKey ? ` · Parent: ${module.parentModuleKey}` : ''}
                    </p>
                    {module.aliases.length > 0 ? (
                      <p className="mt-1 text-xs text-[var(--muted-foreground)]">Aliases: {module.aliases.join(', ')}</p>
                    ) : null}
                  </article>
                ))}
              </div>
            </CardContent>
          </Card>
        </>
      ) : null}
    </div>
  );
}
