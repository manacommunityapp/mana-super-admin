import { useCallback, useEffect, useMemo, useState } from 'react';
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
  StatCard,
} from '@manacommunityapp/ui-kit';
import { controlCenterApi } from './controlCenterApi';
import { FeatureFlagsView, IntegrationsCenterView } from './IntegrationsAndFlagsPanels';
import { AppsAndRecoveryView, GovernanceChangesView, JobExecutionHistoryCard, PaymentOpsView } from './GovernancePaymentsRecoveryPanels';
import {
  buildTopologyNodes,
  computeErGraphLayout,
  computeTopologyLayout,
  environmentOf,
  filterApiCatalog,
  filterDetailedSchema,
  formatBytes,
  formatLatency,
  formatPercent,
  formatTimestamp,
  formatUptime,
  generateManaBuddyDiagnostics,
  healthBadgeVariant,
  healthBorderClass,
  summarizeServices,
} from './controlCenterModel';
import type {
  ApiGroup,
  BasicTableSchema,
  ControlCenterTab,
  DatabasePerformanceResponse,
  DetailedDbSchemaResponse,
  GatewayAnomalyReport,
  GatewayServiceInventoryEntry,
  MigrationHistoryResponse,
  ModuleCatalogResponse,
  PlatformOpsOverviewDto,
  PlatformOpsSnapshot,
  SystemLogResponse,
  SystemStatsResponse,
  TelemetryEnvelope,
  TopologyNode,
} from './types';

const TABS: Array<{ id: ControlCenterTab; label: string; href: string }> = [
  { id: 'overview', label: 'Command Center', href: '/architecture' },
  { id: 'map', label: 'Architecture Map', href: '/architecture/map' },
  { id: 'modules', label: 'Modules & Services', href: '/architecture/modules' },
  { id: 'tenants', label: 'Tenant Health', href: '/architecture/tenants' },
  { id: 'database', label: 'Database & ER', href: '/architecture/database' },
  { id: 'apis', label: 'API Catalog', href: '/architecture/apis' },
  { id: 'logs', label: 'Logs & Traces', href: '/architecture/logs' },
  { id: 'operations', label: 'Queues, Jobs & Ops', href: '/architecture/operations' },
  { id: 'integrations', label: 'Integrations', href: '/architecture/integrations' },
  { id: 'configuration', label: 'Feature Flags', href: '/architecture/configuration' },
  { id: 'governance', label: 'Governance', href: '/architecture/governance' },
  { id: 'payments', label: 'Payment Ops', href: '/architecture/payments' },
  { id: 'recovery', label: 'Apps & Recovery', href: '/architecture/recovery' },
];

function resolveTab(pathname: string): ControlCenterTab {
  const clean = pathname.replace(/\/+$/, '');
  const match = TABS.find((t) => t.href === clean);
  return match ? match.id : 'overview';
}

function SourceTag({ source, fetchedAt, error }: { source: string; fetchedAt?: string; error?: string | null }) {
  return (
    <p className="text-[11px] text-slate-500">
      Source: <code className="font-mono">{source}</code>
      {fetchedAt ? ` · Updated ${formatTimestamp(fetchedAt)}` : ''}
      {error ? <span className="ml-1 text-red-700">· Unavailable ({error})</span> : null}
    </p>
  );
}

export default function PlatformControlCenterPage({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate(href: string): void;
}) {
  const activeTab = resolveTab(pathname);
  const [refreshInterval, setRefreshInterval] = useState<number>(0);
  const [showBuddy, setShowBuddy] = useState(false);
  const [busyAction, setBusyAction] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [overviewEnv, setOverviewEnv] = useState<TelemetryEnvelope<PlatformOpsOverviewDto> | null>(null);
  const [snapshotEnv, setSnapshotEnv] = useState<TelemetryEnvelope<PlatformOpsSnapshot> | null>(null);
  const [inventoryEnv, setInventoryEnv] = useState<TelemetryEnvelope<Record<string, GatewayServiceInventoryEntry>> | null>(null);
  const [dependenciesEnv, setDependenciesEnv] = useState<TelemetryEnvelope<Record<string, string[]>> | null>(null);
  const [anomaliesEnv, setAnomaliesEnv] = useState<TelemetryEnvelope<GatewayAnomalyReport> | null>(null);
  const [moduleCatalogEnv, setModuleCatalogEnv] = useState<TelemetryEnvelope<ModuleCatalogResponse> | null>(null);
  const [loadingCore, setLoadingCore] = useState(true);

  const [detailedSchemaEnv, setDetailedSchemaEnv] = useState<TelemetryEnvelope<DetailedDbSchemaResponse> | null>(null);
  const [basicSchemaEnv, setBasicSchemaEnv] = useState<TelemetryEnvelope<BasicTableSchema[]> | null>(null);
  const [migrationsEnv, setMigrationsEnv] = useState<TelemetryEnvelope<MigrationHistoryResponse> | null>(null);
  const [dbPerfEnv, setDbPerfEnv] = useState<TelemetryEnvelope<DatabasePerformanceResponse> | null>(null);
  const [dbLoading, setDbLoading] = useState(false);

  const [apiCatalogEnv, setApiCatalogEnv] = useState<TelemetryEnvelope<ApiGroup[]> | null>(null);
  const [apiLoading, setApiLoading] = useState(false);

  const [logTypesEnv, setLogTypesEnv] = useState<TelemetryEnvelope<string[]> | null>(null);
  const [logsEnv, setLogsEnv] = useState<TelemetryEnvelope<SystemLogResponse> | null>(null);
  const [statsEnv, setStatsEnv] = useState<TelemetryEnvelope<SystemStatsResponse> | null>(null);
  const [logType, setLogType] = useState('APPLICATION');
  const [logLevel, setLogLevel] = useState('');
  const [logSearch, setLogSearch] = useState('');
  const [logLines, setLogLines] = useState(200);
  const [logsLoading, setLogsLoading] = useState(false);

  const envLabel = (import.meta.env.VITE_APP_ENV as string | undefined) || environmentOf(window.location.hostname);
  const isProdEnv = envLabel.toUpperCase().includes('PROD');

  const loadCore = useCallback(async () => {
    setLoadingCore(true);
    const [ov, sn, inv, deps, anom, cat] = await Promise.all([
      controlCenterApi.getOpsOverview(),
      controlCenterApi.getOpsSnapshot(),
      controlCenterApi.getGatewayInventory(),
      controlCenterApi.getGatewayDependencies(),
      controlCenterApi.getGatewayAnomalies(),
      controlCenterApi.getModuleCatalog(),
    ]);
    setOverviewEnv(ov);
    setSnapshotEnv(sn);
    setInventoryEnv(inv);
    setDependenciesEnv(deps);
    setAnomaliesEnv(anom);
    setModuleCatalogEnv(cat);
    setLoadingCore(false);
  }, []);

  const loadDatabase = useCallback(async () => {
    setDbLoading(true);
    const [det, mig, perf] = await Promise.all([
      controlCenterApi.getDetailedDbSchema(),
      controlCenterApi.getMigrationHistory(),
      controlCenterApi.getDatabasePerformance(),
    ]);
    setDetailedSchemaEnv(det);
    setMigrationsEnv(mig);
    setDbPerfEnv(perf);
    if (!det.data) {
      setBasicSchemaEnv(await controlCenterApi.getBasicDbSchema());
    }
    setDbLoading(false);
  }, []);

  const loadApis = useCallback(async () => {
    setApiLoading(true);
    setApiCatalogEnv(await controlCenterApi.getApiCatalog());
    setApiLoading(false);
  }, []);

  const loadLogs = useCallback(async () => {
    setLogsLoading(true);
    const [types, logData, stats] = await Promise.all([
      controlCenterApi.getLogTypes(),
      controlCenterApi.getLogs({ lines: logLines, level: logLevel || undefined, search: logSearch, logType }),
      controlCenterApi.getSystemStats(),
    ]);
    setLogTypesEnv(types);
    setLogsEnv(logData);
    setStatsEnv(stats);
    setLogsLoading(false);
  }, [logLevel, logLines, logSearch, logType]);

  useEffect(() => {
    void loadCore();
  }, [loadCore]);

  useEffect(() => {
    if (activeTab === 'database' && !detailedSchemaEnv && !dbLoading) void loadDatabase();
    if (activeTab === 'apis' && !apiCatalogEnv && !apiLoading) void loadApis();
    if (activeTab === 'logs' && !logsEnv && !logsLoading) void loadLogs();
  }, [activeTab, apiCatalogEnv, apiLoading, detailedSchemaEnv, dbLoading, loadApis, loadDatabase, loadLogs, logsEnv, logsLoading]);

  useEffect(() => {
    if (refreshInterval <= 0) return;
    const timer = window.setInterval(() => {
      void loadCore();
      if (activeTab === 'logs') void loadLogs();
    }, refreshInterval * 1000);
    return () => window.clearInterval(timer);
  }, [activeTab, loadCore, loadLogs, refreshInterval]);

  const overview = overviewEnv?.data ?? null;
  const snapshot = snapshotEnv?.data ?? null;
  const diagnostics = useMemo(() => generateManaBuddyDiagnostics(overview, snapshot), [overview, snapshot]);

  async function handleProbeNow() {
    setBusyAction(true);
    setNotice(null);
    const res = await controlCenterApi.probeServicesNow();
    if (res.data) {
      setNotice({ variant: 'success', text: `Live probe finished across ${res.data.length} service(s).` });
      await loadCore();
    } else {
      setNotice({ variant: 'error', text: res.error || 'Could not trigger service probe.' });
    }
    setBusyAction(false);
  }

  async function handleAcknowledgeIncident(id: string) {
    setBusyAction(true);
    setNotice(null);
    try {
      await controlCenterApi.acknowledgeIncident(id);
      setNotice({ variant: 'success', text: `Incident ${id} acknowledged.` });
      await loadCore();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Failed to acknowledge incident.' });
    } finally {
      setBusyAction(false);
    }
  }

  async function handleResolveAlert(alertId: number) {
    setBusyAction(true);
    setNotice(null);
    try {
      await controlCenterApi.resolvePlatformAlert(alertId);
      setNotice({ variant: 'success', text: `Alert #${alertId} resolved.` });
      await loadCore();
    } catch (cause) {
      setNotice({ variant: 'error', text: cause instanceof Error ? cause.message : 'Failed to resolve alert.' });
    } finally {
      setBusyAction(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Platform Control Center"
        description="Unified SUPER_ADMIN architecture topology, service health, database intelligence, API catalog, logs, and operational telemetry."
        actions={(
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={isProdEnv ? 'danger' : 'warning'}>{envLabel}</Badge>
            <select
              aria-label="Auto-refresh interval"
              className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-medium text-slate-700"
              value={refreshInterval}
              onChange={(e) => setRefreshInterval(Number(e.target.value))}
            >
              <option value={0}>Auto-refresh: Off</option>
              <option value={15}>Every 15s</option>
              <option value={30}>Every 30s</option>
              <option value={60}>Every 60s</option>
            </select>
            <Button size="sm" variant="outline" onClick={() => setShowBuddy((v) => !v)}>
              {showBuddy ? 'Hide Mana Buddy' : 'Ask Mana Buddy'}
            </Button>
            <Button size="sm" variant="outline" disabled={busyAction} onClick={() => void handleProbeNow()}>
              Probe Services
            </Button>
            <Button
              size="sm"
              disabled={loadingCore}
              onClick={() => {
                void loadCore();
                if (activeTab === 'database') void loadDatabase();
                if (activeTab === 'apis') void loadApis();
                if (activeTab === 'logs') void loadLogs();
              }}
            >
              Refresh
            </Button>
          </div>
        )}
      />

      <nav aria-label="Platform Control Center sections" className="hidden sm:flex flex-wrap gap-1.5 rounded-xl border border-slate-200 bg-white p-1.5">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => onNavigate(tab.href)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              activeTab === tab.id
                ? 'bg-emerald-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </nav>

      {/* Compact mobile section switcher + desktop-only notice for DB/Config */}
      <div className="space-y-2 sm:hidden">
        <select
          aria-label="Control Center section"
          className="h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm font-medium"
          value={TABS.find((t) => t.id === activeTab)?.href ?? '/architecture'}
          onChange={(e) => onNavigate(e.target.value)}
        >
          {TABS.map((tab) => (
            <option key={tab.id} value={tab.href}>{tab.label}</option>
          ))}
        </select>
        {(activeTab === 'database' || activeTab === 'configuration' || activeTab === 'map') ? (
          <NotificationBanner variant="info">
            Mobile mode prioritizes health status, alerts, and incident acknowledgment. Use a desktop viewport for full ER, topology, and configuration editing.
          </NotificationBanner>
        ) : null}
      </div>

      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      {showBuddy ? (
        <Card className="border-indigo-200 bg-indigo-50/40">
          <CardHeader>
            <CardTitle className="flex items-center justify-between text-base">
              <span>Mana Buddy — Evidence-Based Ops Diagnostics</span>
              <Badge variant="default">Read-only advisory</Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {diagnostics.map((d) => (
              <div key={d.id} className="rounded-lg border border-slate-200 bg-white p-3.5 text-sm space-y-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={d.severity === 'CRITICAL' ? 'danger' : d.severity === 'WARNING' ? 'warning' : 'default'}>{d.severity}</Badge>
                  <span className="font-semibold">{d.title}</span>
                </div>
                {d.observedEvidence.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Observed Evidence</p>
                    <ul className="list-disc pl-5 text-xs text-slate-700 space-y-0.5">
                      {d.observedEvidence.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                ) : null}
                {d.unavailableSignals.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase text-amber-700">Unavailable Signals (not assumed healthy)</p>
                    <ul className="list-disc pl-5 text-xs text-amber-800 space-y-0.5">
                      {d.unavailableSignals.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                ) : null}
                {d.recommendedChecks.length > 0 ? (
                  <div>
                    <p className="text-xs font-semibold uppercase text-slate-500">Recommended Checks</p>
                    <ul className="list-disc pl-5 text-xs text-slate-600 space-y-0.5">
                      {d.recommendedChecks.map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                ) : null}
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {loadingCore && !overviewEnv && !snapshotEnv ? (
        <div className="grid min-h-48 place-items-center"><Spinner label="Loading platform telemetry" /></div>
      ) : activeTab === 'overview' ? (
        <CommandCenterView
          overviewEnv={overviewEnv}
          snapshotEnv={snapshotEnv}
          busy={busyAction}
          onAcknowledge={handleAcknowledgeIncident}
          onResolveAlert={handleResolveAlert}
          onNavigate={onNavigate}
        />
      ) : activeTab === 'map' ? (
        <ArchitectureMapView
          overview={overview}
          dependenciesEnv={dependenciesEnv}
          inventoryEnv={inventoryEnv}
          onProbeNow={handleProbeNow}
          busy={busyAction}
        />
      ) : activeTab === 'modules' ? (
        <ModulesAndServicesView
          catalogEnv={moduleCatalogEnv}
          inventoryEnv={inventoryEnv}
          anomaliesEnv={anomaliesEnv}
          overview={overview}
        />
      ) : activeTab === 'tenants' ? (
        <TenantHealthView snapshotEnv={snapshotEnv} overview={overview} onNavigate={onNavigate} />
      ) : activeTab === 'database' ? (
        <DatabaseExplorerView
          detailedEnv={detailedSchemaEnv}
          basicEnv={basicSchemaEnv}
          migrationsEnv={migrationsEnv}
          perfEnv={dbPerfEnv}
          overview={overview}
          loading={dbLoading}
          onReload={() => void loadDatabase()}
        />
      ) : activeTab === 'apis' ? (
        <ApiCatalogView
          catalogEnv={apiCatalogEnv}
          anomaliesEnv={anomaliesEnv}
          loading={apiLoading}
          onReload={() => void loadApis()}
        />
      ) : activeTab === 'logs' ? (
        <LogsAndTracesView
          logTypes={logTypesEnv?.data ?? ['APPLICATION', 'ERROR', 'SECURITY', 'AUDIT', 'FRONTEND']}
          logsEnv={logsEnv}
          statsEnv={statsEnv}
          overview={overview}
          logType={logType}
          logLevel={logLevel}
          logSearch={logSearch}
          logLines={logLines}
          loading={logsLoading}
          onChangeLogType={setLogType}
          onChangeLogLevel={setLogLevel}
          onChangeLogSearch={setLogSearch}
          onChangeLogLines={setLogLines}
          onReload={() => void loadLogs()}
        />
      ) : activeTab === 'integrations' ? (
        <IntegrationsCenterView />
      ) : activeTab === 'configuration' ? (
        <FeatureFlagsView />
      ) : activeTab === 'governance' ? (
        <GovernanceChangesView />
      ) : activeTab === 'payments' ? (
        <PaymentOpsView />
      ) : activeTab === 'recovery' ? (
        <AppsAndRecoveryView onNavigate={onNavigate} />
      ) : (
        <OperationsView overviewEnv={overviewEnv} snapshotEnv={snapshotEnv} />
      )}
    </div>
  );
}

function CommandCenterView({
  overviewEnv,
  snapshotEnv,
  busy,
  onAcknowledge,
  onResolveAlert,
  onNavigate,
}: {
  overviewEnv: TelemetryEnvelope<PlatformOpsOverviewDto> | null;
  snapshotEnv: TelemetryEnvelope<PlatformOpsSnapshot> | null;
  busy: boolean;
  onAcknowledge(id: string): Promise<void>;
  onResolveAlert(id: number): Promise<void>;
  onNavigate(href: string): void;
}) {
  const overview = overviewEnv?.data ?? null;
  const snapshot = snapshotEnv?.data ?? null;
  const svcSummary = summarizeServices(overview?.services ?? []);
  const m = overview?.clusterMetrics;

  return (
    <div className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Overall Status"
          value={overview?.overallStatus ?? 'UNAVAILABLE'}
          helper={overview ? `${svcSummary.up} UP · ${svcSummary.degraded} degraded · ${svcSummary.down} down · ${svcSummary.unknown} unknown` : 'Ops overview offline'}
        />
        <StatCard
          label="API P95 Latency"
          value={m?.p95LatencyMs != null ? formatLatency(m.p95LatencyMs) : snapshot && snapshot.apiHealth.p95LatencyMs >= 0 ? formatLatency(snapshot.apiHealth.p95LatencyMs) : 'Unavailable'}
          helper={m ? `${m.totalRequestsTracked.toLocaleString()} req · ${m.overallErrorRate.toFixed(2)}% 5xx` : 'No collector data'}
        />
        <StatCard
          label="CPU / JVM Memory"
          value={m ? `${formatPercent(m.cpuLoadPercent)} / ${formatPercent(m.jvmPercent)}` : 'Unavailable'}
          helper={m ? `Uptime ${formatUptime(m.uptimeSeconds)} · ${m.activeThreads} threads` : 'JVM metrics unavailable'}
        />
        <StatCard
          label="DB Pool Active"
          value={snapshot && snapshot.dbPool.maxPoolSize > 0 ? `${snapshot.dbPool.activeConnections}/${snapshot.dbPool.maxPoolSize}` : overview?.databasePools?.[0] ? `${overview.databasePools[0].activeConnections}/${overview.databasePools[0].maxPoolSize}` : 'Unavailable'}
          helper={snapshot ? `Waiting: ${snapshot.dbPool.waitingThreads} · Outbox pending: ${snapshot.jobStats.pendingOutbox}` : 'Hikari telemetry unavailable'}
        />
      </div>

      {/* Priority mobile incident triage banner */}
      {(overview?.activeIncidents.length || snapshot?.openAlerts.length) ? (
        <Card className="border-red-200 bg-red-50/60 sm:hidden">
          <CardHeader><CardTitle className="text-sm text-red-900">Mobile Incident Triage</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overview?.activeIncidents.map((inc) => (
              <div key={inc.id} className="space-y-1.5 rounded-lg bg-white p-2.5 text-xs shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{inc.title}</span>
                  <Badge variant={inc.severity === 'CRITICAL' ? 'danger' : 'warning'}>{inc.severity}</Badge>
                </div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void onAcknowledge(inc.id)}>Acknowledge</Button>
              </div>
            ))}
            {snapshot?.openAlerts.map((alert) => (
              <div key={alert.id} className="space-y-1.5 rounded-lg bg-white p-2.5 text-xs shadow-sm">
                <p className="font-semibold">{alert.title}</p>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void onResolveAlert(alert.id)}>Resolve</Button>
              </div>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {overview?.telemetryNotes?.length ? (
        <NotificationBanner variant="warning">
          <strong>Partial telemetry coverage:</strong> {overview.telemetryNotes.slice(0, 4).join(' ')}
          {overview.telemetryNotes.length > 4 ? ` (+${overview.telemetryNotes.length - 4} more)` : ''}
        </NotificationBanner>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Service Health Matrix</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overview?.services.length ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b text-xs uppercase text-slate-500">
                      <th className="py-2 pr-3">Service</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3">Latency</th>
                      <th className="py-2">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {overview.services.map((svc) => (
                      <tr key={svc.id} className="border-b last:border-0">
                        <td className="py-2 pr-3 font-medium">{svc.name} <span className="text-xs text-slate-400">:{svc.port}</span></td>
                        <td className="py-2 pr-3"><Badge variant={healthBadgeVariant(svc.status)}>{svc.status}</Badge></td>
                        <td className="py-2 pr-3 font-mono text-xs">{formatLatency(svc.latencyMs)}</td>
                        <td className="py-2 text-xs text-slate-600">{svc.details}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : <EmptyState title={overview ? 'No service probes returned' : 'Service health is unavailable'} description="Check SUPER_ADMIN connectivity to /api/admin/ops/overview." />}
            {overviewEnv ? <SourceTag source={overviewEnv.source} fetchedAt={overviewEnv.fetchedAt} error={overviewEnv.error} /> : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Active Incidents &amp; Platform Alerts</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {overview?.activeIncidents.length ? overview.activeIncidents.map((inc) => (
              <div key={inc.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/50 p-3 text-sm">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <Badge variant={inc.severity === 'CRITICAL' ? 'danger' : 'warning'}>{inc.severity}</Badge>
                    <span className="font-semibold">{inc.title}</span>
                  </div>
                  <p className="text-xs text-slate-600">{inc.message}</p>
                </div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void onAcknowledge(inc.id)}>Acknowledge</Button>
              </div>
            )) : <p className="text-sm text-slate-500">{overview ? 'No active live-probe incidents.' : 'Incidents are unavailable. There may be some that are not shown here.'}</p>}

            {snapshot?.openAlerts.length ? (
              <div className="space-y-2 border-t pt-3">
                <p className="text-xs font-semibold uppercase text-slate-500">Persisted Platform Alerts ({snapshot.openAlerts.length})</p>
                {snapshot.openAlerts.map((alert) => (
                  <div key={alert.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/50 p-3 text-sm">
                    <div>
                      <p className="font-medium">{alert.title}</p>
                      <p className="text-xs text-slate-600">{alert.description}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void onResolveAlert(alert.id)}>Resolve</Button>
                  </div>
                ))}
              </div>
            ) : null}
            {snapshotEnv ? <SourceTag source={snapshotEnv.source} fetchedAt={snapshotEnv.fetchedAt} error={snapshotEnv.error} /> : null}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Recent 5xx Failures &amp; Trace IDs</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overview?.recentFailures.length ? overview.recentFailures.slice(0, 8).map((f) => (
              <div key={f.id} className="rounded-lg border p-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-semibold text-red-700">{f.method} {f.path}</span>
                  <Badge variant="danger">{f.statusCode}</Badge>
                </div>
                <p className="mt-1 text-slate-600">{f.errorMessage}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-500">Correlation: {f.correlationId} · {formatLatency(f.latencyMs)} · {formatTimestamp(f.timestamp)}</p>
              </div>
            )) : <p className="text-sm text-slate-500">{overview ? 'No 5xx failures recorded by the in-memory collector.' : 'Failures are unavailable. There may be some that are not shown here.'}</p>}
            <Button size="sm" variant="outline" onClick={() => onNavigate('/architecture/logs')}>Open Logs &amp; Traces</Button>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Quick Console Navigation</CardTitle></CardHeader>
          <CardContent className="grid gap-2 sm:grid-cols-2 text-sm">
            {[
              ['Live Architecture Map', '/architecture/map'],
              ['Database & ER Explorer', '/architecture/database'],
              ['API Catalog & Anomalies', '/architecture/apis'],
              ['FinOps & WORM Forensics', '/platform-ops'],
              ['Provisioning, Comms & DPDP', '/comms-provision'],
              ['Platform Settings & Flags', '/settings'],
            ].map(([label, href]) => (
              <button
                key={href}
                type="button"
                onClick={() => onNavigate(href)}
                className="rounded-lg border border-slate-200 p-3 text-left font-medium text-emerald-800 hover:bg-emerald-50"
              >
                {label}
              </button>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function ArchitectureMapView({
  overview,
  dependenciesEnv,
  inventoryEnv,
  onProbeNow,
  busy,
}: {
  overview: PlatformOpsOverviewDto | null;
  dependenciesEnv: TelemetryEnvelope<Record<string, string[]>> | null;
  inventoryEnv: TelemetryEnvelope<Record<string, GatewayServiceInventoryEntry>> | null;
  onProbeNow(): Promise<void>;
  busy: boolean;
}) {
  const nodes = useMemo(
    () => buildTopologyNodes(overview?.services ?? [], dependenciesEnv?.data ?? null, inventoryEnv?.data ?? null),
    [overview?.services, dependenciesEnv?.data, inventoryEnv?.data],
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'diagram' | 'layers'>('diagram');
  const selected: TopologyNode | null = nodes.find((n) => n.id === selectedId) ?? nodes[0] ?? null;
  const layout = useMemo(() => computeTopologyLayout(nodes), [nodes]);

  const statusFill = (status: TopologyNode['status']) =>
    status === 'UP' ? '#ecfdf5' : status === 'DEGRADED' ? '#fffbeb' : status === 'DOWN' ? '#fef2f2' : '#f8fafc';
  const statusStroke = (status: TopologyNode['status']) =>
    status === 'UP' ? '#10b981' : status === 'DEGRADED' ? '#f59e0b' : status === 'DOWN' ? '#ef4444' : '#94a3b8';

  const layers: Array<{ key: TopologyNode['layer']; title: string }> = [
    { key: 'edge', title: 'Clients & Edge' },
    { key: 'gateway', title: 'API Gateway' },
    { key: 'core', title: 'Core Platform' },
    { key: 'domain', title: 'Domain Microservices' },
    { key: 'infra', title: 'Data & Infrastructure' },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="space-y-4 lg:col-span-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex flex-wrap items-center justify-between gap-2">
              <span>Live Topology Map</span>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <Button size="sm" variant={viewMode === 'diagram' ? 'primary' : 'outline'} onClick={() => setViewMode('diagram')}>Graph</Button>
                <Button size="sm" variant={viewMode === 'layers' ? 'primary' : 'outline'} onClick={() => setViewMode('layers')}>Cards</Button>
                <Badge variant="success">UP</Badge>
                <Badge variant="warning">DEGRADED</Badge>
                <Badge variant="danger">DOWN</Badge>
                <Badge variant="default">UNKNOWN</Badge>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void onProbeNow()}>Re-probe</Button>
              </div>
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {viewMode === 'diagram' ? (
              <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                <svg
                  role="img"
                  aria-label="Interactive platform architecture dependency diagram"
                  width={layout.width}
                  height={layout.height}
                  className="mx-auto block"
                >
                  <defs>
                    <marker id="topo-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#94a3b8" />
                    </marker>
                    <marker id="topo-arrow-active" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                      <path d="M 0 0 L 10 5 L 0 10 z" fill="#047857" />
                    </marker>
                  </defs>
                  {layout.edges.map((edge) => {
                    const active = selected && (edge.sourceId === selected.id || edge.targetId === selected.id);
                    const midY = (edge.y1 + edge.y2) / 2;
                    return (
                      <path
                        key={edge.id}
                        d={`M ${edge.x1} ${edge.y1} C ${edge.x1} ${midY}, ${edge.x2} ${midY}, ${edge.x2} ${edge.y2}`}
                        fill="none"
                        stroke={active ? '#047857' : '#cbd5e1'}
                        strokeWidth={active ? 2.2 : 1.3}
                        markerEnd={active ? 'url(#topo-arrow-active)' : 'url(#topo-arrow)'}
                      />
                    );
                  })}
                  {layout.nodes.map((pn) => {
                    const isSelected = selected?.id === pn.item.id;
                    return (
                      <g
                        key={pn.item.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`${pn.item.label}, status ${pn.item.status}`}
                        className="cursor-pointer focus:outline-none"
                        onClick={() => setSelectedId(pn.item.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedId(pn.item.id);
                          }
                        }}
                      >
                        <rect
                          x={pn.x}
                          y={pn.y}
                          width={pn.width}
                          height={pn.height}
                          rx={10}
                          fill={statusFill(pn.item.status)}
                          stroke={isSelected ? '#047857' : statusStroke(pn.item.status)}
                          strokeWidth={isSelected ? 2.5 : 1.5}
                        />
                        <text x={pn.x + 12} y={pn.y + 23} fontSize="12" fontWeight="600" fill="#0f172a">
                          {pn.item.label.length > 24 ? `${pn.item.label.slice(0, 23)}…` : pn.item.label}
                        </text>
                        <text x={pn.x + 12} y={pn.y + 42} fontSize="10" fontFamily="monospace" fill="#475569">
                          {pn.item.status} · {pn.item.port ? `:${pn.item.port}` : 'edge'} · {pn.item.latencyMs != null ? formatLatency(pn.item.latencyMs) : 'Unprobed'}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            ) : (
              layers.map((layer) => {
                const items = nodes.filter((n) => n.layer === layer.key);
                if (items.length === 0) return null;
                return (
                  <section key={layer.key} className="space-y-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">{layer.title} ({items.length})</h3>
                    <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
                      {items.map((node) => (
                        <button
                          key={node.id}
                          type="button"
                          onClick={() => setSelectedId(node.id)}
                          className={`rounded-xl border p-3 text-left transition ${healthBorderClass(node.status)} ${
                            selected?.id === node.id ? 'ring-2 ring-emerald-600' : 'hover:shadow-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="truncate text-xs font-semibold text-slate-900">{node.label}</span>
                            <Badge variant={healthBadgeVariant(node.status)}>{node.status}</Badge>
                          </div>
                          <p className="mt-1 font-mono text-[11px] text-slate-600">
                            {node.port ? `:${node.port}` : 'edge'} · {node.latencyMs != null ? formatLatency(node.latencyMs) : 'Unprobed'}
                          </p>
                        </button>
                      ))}
                    </div>
                  </section>
                );
              })
            )}
            {dependenciesEnv ? <SourceTag source={dependenciesEnv.source} fetchedAt={dependenciesEnv.fetchedAt} error={dependenciesEnv.error} /> : null}
          </CardContent>
        </Card>
      </div>

      <Card className="h-fit">
        <CardHeader><CardTitle>Node Inspector</CardTitle></CardHeader>
        <CardContent className="space-y-3 text-sm">
          {selected ? (
            <>
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{selected.label}</h3>
                <Badge variant={healthBadgeVariant(selected.status)}>{selected.status}</Badge>
              </div>
              <dl className="space-y-1.5 text-xs">
                <div className="flex justify-between"><dt className="text-slate-500">Node ID</dt><dd className="font-mono">{selected.id}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Layer</dt><dd className="uppercase">{selected.layer}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Port</dt><dd className="font-mono">{selected.port ?? '—'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Latency</dt><dd className="font-mono">{formatLatency(selected.latencyMs)}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Error rate</dt><dd className="font-mono">{selected.errorRatePercent != null ? formatPercent(selected.errorRatePercent) : 'Unavailable'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Version</dt><dd className="font-mono">{selected.version || 'unknown'}</dd></div>
                <div className="flex justify-between"><dt className="text-slate-500">Telemetry source</dt><dd className="font-mono">{selected.source}</dd></div>
              </dl>
              <div className="rounded-lg bg-slate-50 p-2.5 text-xs text-slate-700">{selected.details}</div>
              <div>
                <p className="text-xs font-semibold uppercase text-slate-500">Dependencies ({selected.dependencies.length})</p>
                {selected.dependencies.length > 0 ? (
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {selected.dependencies.map((dep) => (
                      <button
                        key={dep}
                        type="button"
                        onClick={() => { if (nodes.some((n) => n.id === dep)) setSelectedId(dep); }}
                        className="rounded border border-slate-300 bg-white px-2 py-0.5 font-mono text-[11px] hover:bg-slate-100"
                      >
                        {dep}
                      </button>
                    ))}
                  </div>
                ) : <p className="text-xs text-slate-500">None reported.</p>}
              </div>
            </>
          ) : <p className="text-slate-500">Select a node to inspect live details.</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function ModulesAndServicesView({
  catalogEnv,
  inventoryEnv,
  anomaliesEnv,
  overview,
}: {
  catalogEnv: TelemetryEnvelope<ModuleCatalogResponse> | null;
  inventoryEnv: TelemetryEnvelope<Record<string, GatewayServiceInventoryEntry>> | null;
  anomaliesEnv: TelemetryEnvelope<GatewayAnomalyReport> | null;
  overview: PlatformOpsOverviewDto | null;
}) {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();
  const modules = (catalogEnv?.data?.modules ?? []).filter((m) =>
    !q || m.label.toLowerCase().includes(q) || m.key.toLowerCase().includes(q) || m.category.toLowerCase().includes(q),
  );
  const inventoryEntries = Object.entries(inventoryEnv?.data ?? {}).filter(([k, v]) =>
    !q || k.toLowerCase().includes(q) || String(v.owningService ?? '').toLowerCase().includes(q) || String(v.owningTeam ?? '').toLowerCase().includes(q),
  );
  const anomalies = anomaliesEnv?.data;

  return (
    <div className="space-y-4">
      <Input placeholder="Filter modules, services, teams, or categories..." value={search} onChange={(e) => setSearch(e.target.value)} />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Canonical Modules" value={catalogEnv?.data ? catalogEnv.data.modules.length : 'Unavailable'} helper={catalogEnv?.data ? `Catalog v${catalogEnv.data.version}` : 'Catalog offline'} />
        <StatCard label="Gateway Services" value={inventoryEnv?.data ? Object.keys(inventoryEnv.data).length : 'Unavailable'} helper={inventoryEnv?.error ? 'Gateway inventory unreachable' : 'From route registry'} />
        <StatCard
          label="Route Anomalies"
          value={anomalies ? ((anomalies.duplicatedEndpoints?.length ?? 0) + (anomalies.portCollisions?.length ?? 0) + (anomalies.orphanedRoutes?.length ?? 0)) : 'Unavailable'}
          helper={anomalies ? `Dup: ${anomalies.duplicatedEndpoints?.length ?? 0} · Port: ${anomalies.portCollisions?.length ?? 0} · Orphan: ${anomalies.orphanedRoutes?.length ?? 0}` : 'Anomaly report unavailable'}
        />
      </div>

      <Card>
        <CardHeader><CardTitle>Gateway Service Inventory ({inventoryEntries.length})</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {inventoryEntries.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-slate-500">
                    <th className="py-2 pr-3">Service</th>
                    <th className="py-2 pr-3">Team</th>
                    <th className="py-2 pr-3">Port</th>
                    <th className="py-2 pr-3">Database</th>
                    <th className="py-2">Verification Contract</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryEntries.map(([id, entry]) => (
                    <tr key={id} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{String(entry.owningService || id)} <div className="font-mono text-[11px] text-slate-400">{id}</div></td>
                      <td className="py-2 pr-3 text-xs">{String(entry.owningTeam || '—')}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{entry.devPort ?? '—'}</td>
                      <td className="py-2 pr-3 font-mono text-xs">{entry.databaseOwnership?.databaseName || '—'}</td>
                      <td className="py-2 text-xs text-slate-600">{String(entry.requiredVerification || '—')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-slate-500">{inventoryEnv?.error ? `Gateway inventory unavailable: ${inventoryEnv.error}` : 'No matching gateway services.'}</p>}
          {inventoryEnv ? <SourceTag source={inventoryEnv.source} fetchedAt={inventoryEnv.fetchedAt} error={inventoryEnv.error} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Canonical Business Module Catalog ({modules.length})</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {modules.map((mod) => {
              const liveSvc = overview?.services.find((s) => s.id.includes(mod.key.toLowerCase()));
              return (
                <div key={mod.key} className="rounded-lg border border-slate-200 p-3 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{mod.label}</span>
                    <Badge variant={liveSvc ? healthBadgeVariant(liveSvc.status) : 'default'}>{liveSvc ? liveSvc.status : mod.category}</Badge>
                  </div>
                  <p className="mt-1 font-mono text-xs text-slate-500">{mod.key}</p>
                </div>
              );
            })}
          </div>
          {catalogEnv ? <SourceTag source={catalogEnv.source} fetchedAt={catalogEnv.fetchedAt} error={catalogEnv.error} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function TenantHealthView({
  snapshotEnv,
  overview,
  onNavigate,
}: {
  snapshotEnv: TelemetryEnvelope<PlatformOpsSnapshot> | null;
  overview: PlatformOpsOverviewDto | null;
  onNavigate(href: string): void;
}) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const tenants = (snapshotEnv?.data?.tenantHealth ?? []).filter((t) => {
    if (statusFilter !== 'ALL' && t.status.toUpperCase() !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    return !q || t.communityName.toLowerCase().includes(q) || String(t.communityId).includes(q);
  });
  const th = overview?.tenantHealth;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Total Communities" value={th ? th.totalTenants : snapshotEnv?.data ? snapshotEnv.data.tenantHealth.length : 'Unavailable'} />
        <StatCard label="Active / Healthy" value={th ? th.healthyTenants : 'Unavailable'} />
        <StatCard label="Inactive / Offline" value={th ? th.offlineTenants : 'Unavailable'} />
        <StatCard label="Onboarded (7d)" value={th ? th.onboardingCompletedLast7Days : 'Unavailable'} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>Community Tenant Health ({tenants.length})</span>
            <div className="flex flex-wrap gap-2">
              <Input placeholder="Search community..." value={search} onChange={(e) => setSearch(e.target.value)} className="w-56" />
              <select
                aria-label="Filter tenant status"
                className="h-10 rounded-lg border border-slate-300 bg-white px-2.5 text-sm"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All statuses</option>
                <option value="ACTIVE">Active</option>
                <option value="INACTIVE">Inactive</option>
              </select>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {tenants.length ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b text-xs uppercase text-slate-500">
                    <th className="py-2 pr-3">Community</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Users</th>
                    <th className="py-2 pr-3">Open Issues</th>
                    <th className="py-2 pr-3">Created</th>
                    <th className="py-2">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {tenants.map((t) => (
                    <tr key={t.communityId} className="border-b last:border-0">
                      <td className="py-2 pr-3 font-medium">{t.communityName} <span className="text-xs text-slate-400">#{t.communityId}</span></td>
                      <td className="py-2 pr-3"><Badge variant={healthBadgeVariant(t.status)}>{t.status}</Badge></td>
                      <td className="py-2 pr-3">{t.residentCount.toLocaleString()}</td>
                      <td className="py-2 pr-3">{t.openIssues.toLocaleString()}</td>
                      <td className="py-2 pr-3 text-xs text-slate-500">{formatTimestamp(t.lastActiveAt)}</td>
                      <td className="py-2">
                        <Button size="sm" variant="outline" onClick={() => onNavigate('/settings')}>Modules</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <EmptyState title={snapshotEnv?.data ? 'No tenant health rows returned' : 'Tenant health is unavailable'} description="Tenant health reads live counts from manacommunity.community." />}
          {snapshotEnv ? <SourceTag source={snapshotEnv.source} fetchedAt={snapshotEnv.fetchedAt} error={snapshotEnv.error} /> : null}
        </CardContent>
      </Card>
    </div>
  );
}

function DatabaseExplorerView({
  detailedEnv,
  basicEnv,
  migrationsEnv,
  perfEnv,
  overview,
  loading,
  onReload,
}: {
  detailedEnv: TelemetryEnvelope<DetailedDbSchemaResponse> | null;
  basicEnv: TelemetryEnvelope<BasicTableSchema[]> | null;
  migrationsEnv: TelemetryEnvelope<MigrationHistoryResponse> | null;
  perfEnv: TelemetryEnvelope<DatabasePerformanceResponse> | null;
  overview: PlatformOpsOverviewDto | null;
  loading: boolean;
  onReload(): void;
}) {
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [query, setQuery] = useState('');
  const [expandedTable, setExpandedTable] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'tables' | 'diagram'>('tables');

  const detailed = detailedEnv?.data ?? null;
  const modules = useMemo(
    () => (detailed ? ['ALL', ...Array.from(new Set(detailed.tables.map((t) => t.module))).sort()] : ['ALL']),
    [detailed],
  );
  const filtered = useMemo(
    () => (detailed ? filterDetailedSchema(detailed, moduleFilter, query) : null),
    [detailed, moduleFilter, query],
  );
  const erLayout = useMemo(
    () => (filtered ? computeErGraphLayout(filtered.tables, filtered.relationships, 18) : null),
    [filtered],
  );

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Introspecting database metadata" /></div>;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Tables" value={detailed ? detailed.tableCount : basicEnv?.data ? basicEnv.data.length : 'Unavailable'} helper={detailed ? `Schema: ${detailed.schemaName}` : 'Basic fallback'} />
        <StatCard label="FK Relationships" value={detailed ? detailed.relationshipCount : 'Unavailable'} />
        <StatCard label="Migrations Executed" value={migrationsEnv?.data?.available ? migrationsEnv.data.totalExecuted : 'Unavailable'} />
        <StatCard label="Pool Active / Max" value={overview?.databasePools?.[0] ? `${overview.databasePools[0].activeConnections}/${overview.databasePools[0].maxPoolSize}` : 'Unavailable'} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>Metadata-Only ER &amp; Table Explorer</span>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant={viewMode === 'tables' ? 'primary' : 'outline'} onClick={() => setViewMode('tables')}>Table Explorer</Button>
              <Button size="sm" variant={viewMode === 'diagram' ? 'primary' : 'outline'} onClick={() => setViewMode('diagram')}>ER Diagram</Button>
              <Button size="sm" variant="outline" onClick={onReload}>Reload Schema</Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {detailed ? (
            <>
              <div className="flex flex-wrap gap-2">
                <Input placeholder="Search table, column, or type..." value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-sm" />
                <div className="flex flex-wrap gap-1">
                  {modules.map((mod) => (
                    <button
                      key={mod}
                      type="button"
                      onClick={() => setModuleFilter(mod)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                        moduleFilter === mod ? 'border-emerald-700 bg-emerald-700 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {mod}
                    </button>
                  ))}
                </div>
              </div>

              {detailed.warnings.length > 0 ? <NotificationBanner variant="warning">{detailed.warnings.join(' · ')}</NotificationBanner> : null}

              {viewMode === 'diagram' && erLayout ? (
                <div className="space-y-2">
                  <div className="overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                    <svg role="img" aria-label="Database entity relationship diagram" width={erLayout.width} height={erLayout.height} className="mx-auto block">
                      {erLayout.edges.map((edge) => {
                        const active = expandedTable && (edge.sourceId === expandedTable || edge.targetId === expandedTable);
                        return (
                          <g key={edge.id}>
                            <line
                              x1={edge.x1}
                              y1={edge.y1}
                              x2={edge.x2}
                              y2={edge.y2}
                              stroke={active ? '#047857' : '#cbd5e1'}
                              strokeWidth={active ? 2.2 : 1.4}
                            />
                          </g>
                        );
                      })}
                      {erLayout.nodes.map((pn) => {
                        const pkCount = pn.item.columns.filter((c) => c.primaryKey).length;
                        const fkCount = pn.item.columns.filter((c) => Boolean(c.foreignKeyTarget)).length;
                        const selected = expandedTable === pn.item.name;
                        return (
                          <g
                            key={pn.item.name}
                            role="button"
                            tabIndex={0}
                            aria-label={`Table ${pn.item.name}`}
                            className="cursor-pointer"
                            onClick={() => { setExpandedTable(pn.item.name); setViewMode('tables'); }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter' || e.key === ' ') {
                                e.preventDefault();
                                setExpandedTable(pn.item.name);
                                setViewMode('tables');
                              }
                            }}
                          >
                            <rect
                              x={pn.x}
                              y={pn.y}
                              width={pn.width}
                              height={pn.height}
                              rx={8}
                              fill={selected ? '#ecfdf5' : '#ffffff'}
                              stroke={selected ? '#047857' : '#94a3b8'}
                              strokeWidth={selected ? 2.2 : 1.3}
                            />
                            <text x={pn.x + 10} y={pn.y + 22} fontSize="11" fontWeight="700" fontFamily="monospace" fill="#0f172a">
                              {pn.item.name.length > 22 ? `${pn.item.name.slice(0, 21)}…` : pn.item.name}
                            </text>
                            <text x={pn.x + 10} y={pn.y + 40} fontSize="10" fill="#475569">
                              {pn.item.module}
                            </text>
                            <text x={pn.x + 10} y={pn.y + 58} fontSize="10" fontFamily="monospace" fill="#64748b">
                              {pn.item.columns.length} cols · {pkCount} PK · {fkCount} FK
                            </text>
                          </g>
                        );
                      })}
                    </svg>
                  </div>
                  {erLayout.truncatedCount > 0 ? (
                    <p className="text-xs text-slate-500">
                      Showing 18 of {filtered?.tables.length ?? 0} tables in graph view. Filter by module or search to focus on a specific relationship cluster. Click any table node to open its full column list.
                    </p>
                  ) : null}
                </div>
              ) : null}

              {viewMode === 'tables' ? (
              <div className="space-y-2">
                {(filtered?.tables ?? []).slice(0, 80).map((tbl) => {
                  const open = expandedTable === tbl.name;
                  return (
                    <div key={tbl.name} className="rounded-lg border border-slate-200">
                      <button
                        type="button"
                        aria-expanded={open}
                        onClick={() => setExpandedTable(open ? null : tbl.name)}
                        className="flex w-full flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-left hover:bg-slate-50"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-mono text-sm font-semibold">{tbl.name}</span>
                          <Badge variant="default">{tbl.module}</Badge>
                        </div>
                        <span className="text-xs text-slate-500">
                          {tbl.columns.length} cols · {tbl.indexes.length} idx · est. {tbl.estimatedRowCount ?? '—'} rows · {formatBytes(tbl.totalSizeBytes)}
                        </span>
                      </button>
                      {open ? (
                        <div className="border-t bg-slate-50/60 p-4 space-y-3">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                              <thead>
                                <tr className="border-b uppercase text-slate-500">
                                  <th className="py-1.5 pr-3">Column</th>
                                  <th className="py-1.5 pr-3">Type</th>
                                  <th className="py-1.5 pr-3">Keys / Constraints</th>
                                  <th className="py-1.5">Default</th>
                                </tr>
                              </thead>
                              <tbody>
                                {tbl.columns.map((col) => (
                                  <tr key={col.name} className="border-b last:border-0">
                                    <td className="py-1.5 pr-3 font-mono font-medium">{col.name}</td>
                                    <td className="py-1.5 pr-3 font-mono text-slate-600">{col.dataType}</td>
                                    <td className="py-1.5 pr-3 space-x-1">
                                      {col.primaryKey ? <Badge variant="success">PK</Badge> : null}
                                      {col.foreignKeyTarget ? <Badge variant="warning">FK → {col.foreignKeyTarget}</Badge> : null}
                                      {col.unique ? <Badge variant="default">UQ</Badge> : null}
                                      {!col.nullable ? <Badge variant="default">NOT NULL</Badge> : null}
                                    </td>
                                    <td className="py-1.5 font-mono text-slate-500">{col.defaultValue || '—'}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                          {tbl.indexes.length > 0 ? (
                            <p className="text-[11px] text-slate-600"><strong>Indexes:</strong> <span className="font-mono">{tbl.indexes.join(', ')}</span></p>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
                {(filtered?.tables.length ?? 0) > 80 ? <p className="text-xs text-slate-500">Showing first 80 of {filtered?.tables.length} tables. Filter by module or search to narrow down.</p> : null}
              </div>
              ) : null}

              {filtered && filtered.relationships.length > 0 ? (
                <div className="space-y-2 border-t pt-4">
                  <h3 className="text-sm font-semibold">Foreign Key Relationships ({filtered.relationships.length})</h3>
                  <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 text-xs font-mono">
                    {filtered.relationships.slice(0, 45).map((rel, i) => (
                      <div key={`${rel.constraintName}-${i}`} className="rounded border bg-white px-2.5 py-1.5">
                        {rel.sourceTable}.{rel.sourceColumn} → {rel.targetTable}.{rel.targetColumn}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null}
            </>
          ) : basicEnv?.data ? (
            <div className="space-y-2">
              <NotificationBanner variant="warning">Detailed ER metadata unavailable; showing basic read-only schema fallback from <code>/api/admin/db-schema</code>.</NotificationBanner>
              {basicEnv.data.slice(0, 50).map((t) => (
                <div key={t.name} className="rounded border p-2.5 text-xs">
                  <p className="font-mono font-semibold">{t.name}</p>
                  <p className="mt-1 font-mono text-slate-600">{t.columns.join(', ')}</p>
                </div>
              ))}
            </div>
          ) : <EmptyState title="Database schema unavailable" description={detailedEnv?.error || 'Ensure backend is connected and signed in as SUPER_ADMIN.'} />}
          {detailedEnv ? <SourceTag source={detailedEnv.source} fetchedAt={detailedEnv.fetchedAt} error={detailedEnv.error} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>PostgreSQL Performance &amp; Locks</CardTitle></CardHeader>
        <CardContent className="space-y-4 text-xs">
          {perfEnv?.data ? (
            <>
              <div className="flex flex-wrap gap-2">
                {perfEnv.data.connectionStates.length ? perfEnv.data.connectionStates.map((cs) => (
                  <Badge key={cs.state} variant="default">{cs.state}: {cs.count}</Badge>
                )) : <span className="text-slate-500">No pg_stat_activity rows returned.</span>}
              </div>

              {perfEnv.data.warnings.length ? (
                <NotificationBanner variant="warning">{perfEnv.data.warnings.join(' · ')}</NotificationBanner>
              ) : null}

              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <p className="mb-1.5 font-semibold uppercase text-slate-500">Slow Queries (pg_stat_statements)</p>
                  {perfEnv.data.slowQueriesAvailable && perfEnv.data.slowQueries.length ? (
                    <div className="space-y-1.5">
                      {perfEnv.data.slowQueries.slice(0, 8).map((q, i) => (
                        <div key={i} className="rounded border bg-slate-50 p-2">
                          <div className="flex justify-between font-mono text-[11px] font-semibold">
                            <span>Mean: {q.meanExecTimeMs.toFixed(2)} ms</span>
                            <span>Calls: {q.calls.toLocaleString()}</span>
                          </div>
                          <p className="mt-1 break-all font-mono text-[11px] text-slate-700">{q.queryPreview}</p>
                        </div>
                      ))}
                    </div>
                  ) : <p className="text-slate-500">{perfEnv.data.slowQueriesNote}</p>}
                </div>

                <div>
                  <p className="mb-1.5 font-semibold uppercase text-slate-500">Active Locks ({perfEnv.data.activeLocks.length})</p>
                  {perfEnv.data.activeLocks.length ? (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left">
                        <thead><tr className="border-b uppercase text-slate-500"><th className="py-1 pr-2">PID</th><th className="py-1 pr-2">Relation</th><th className="py-1 pr-2">Mode</th><th className="py-1">Granted</th></tr></thead>
                        <tbody>
                          {perfEnv.data.activeLocks.slice(0, 10).map((lk, i) => (
                            <tr key={`${lk.pid}-${i}`} className="border-b last:border-0">
                              <td className="py-1 pr-2 font-mono">{lk.pid}</td>
                              <td className="py-1 pr-2 font-mono">{lk.relation}</td>
                              <td className="py-1 pr-2 font-mono">{lk.mode}</td>
                              <td className="py-1"><Badge variant={lk.granted ? 'success' : 'warning'}>{lk.granted ? 'Yes' : 'Waiting'}</Badge></td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : <p className="text-slate-500">No relation/transaction locks reported.</p>}
                </div>
              </div>

              <div>
                <p className="mb-1.5 font-semibold uppercase text-slate-500">Lowest-Scan Indexes (maintenance candidates)</p>
                {perfEnv.data.indexUsage.length ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left">
                      <thead><tr className="border-b uppercase text-slate-500"><th className="py-1 pr-3">Table</th><th className="py-1 pr-3">Index</th><th className="py-1 pr-3">Scans</th><th className="py-1">Size</th></tr></thead>
                      <tbody>
                        {perfEnv.data.indexUsage.slice(0, 12).map((ix, i) => (
                          <tr key={`${ix.indexName}-${i}`} className="border-b last:border-0">
                            <td className="py-1 pr-3 font-mono">{ix.tableName}</td>
                            <td className="py-1 pr-3 font-mono">{ix.indexName}</td>
                            <td className="py-1 pr-3 font-mono">{ix.scans.toLocaleString()}</td>
                            <td className="py-1 font-mono">{formatBytes(ix.sizeBytes)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : <p className="text-slate-500">No pg_stat_user_indexes rows returned.</p>}
              </div>
              <SourceTag source={perfEnv.source} fetchedAt={perfEnv.fetchedAt} error={perfEnv.error} />
            </>
          ) : (
            <p className="text-slate-500">{perfEnv?.error || 'Database performance telemetry unavailable.'}</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Liquibase Migration History</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {migrationsEnv?.data?.available && migrationsEnv.data.recentMigrations.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b uppercase text-slate-500">
                    <th className="py-2 pr-3">ID</th>
                    <th className="py-2 pr-3">Author</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Executed</th>
                    <th className="py-2">File</th>
                  </tr>
                </thead>
                <tbody>
                  {migrationsEnv.data.recentMigrations.slice(0, 20).map((m) => (
                    <tr key={`${m.id}-${m.author}`} className="border-b last:border-0">
                      <td className="py-1.5 pr-3 font-mono font-medium">{m.id}</td>
                      <td className="py-1.5 pr-3">{m.author}</td>
                      <td className="py-1.5 pr-3"><Badge variant="default">{m.execType || '—'}</Badge></td>
                      <td className="py-1.5 pr-3 text-slate-500">{m.executedAt || '—'}</td>
                      <td className="py-1.5 font-mono text-slate-500">{m.filename}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <p className="text-sm text-slate-500">{migrationsEnv?.data?.message || 'Migration history unavailable.'}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function ApiCatalogView({
  catalogEnv,
  anomaliesEnv,
  loading,
  onReload,
}: {
  catalogEnv: TelemetryEnvelope<ApiGroup[]> | null;
  anomaliesEnv: TelemetryEnvelope<GatewayAnomalyReport> | null;
  loading: boolean;
  onReload(): void;
}) {
  const [query, setQuery] = useState('');
  const [method, setMethod] = useState('ALL');
  const [copiedPath, setCopiedPath] = useState<string | null>(null);
  const filtered = useMemo(
    () => filterApiCatalog(catalogEnv?.data ?? [], query, method),
    [catalogEnv?.data, method, query],
  );
  const totalEndpoints = filtered.reduce((acc, g) => acc + g.endpoints.length, 0);

  if (loading) return <div className="grid min-h-48 place-items-center"><Spinner label="Loading REST API catalog" /></div>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Input placeholder="Search controller, path, or handler..." value={query} onChange={(e) => setQuery(e.target.value)} className="max-w-sm" />
        <select aria-label="Filter HTTP method" className="h-10 rounded-lg border border-slate-300 bg-white px-3 text-sm" value={method} onChange={(e) => setMethod(e.target.value)}>
          {['ALL', 'GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
        <Button size="sm" variant="outline" onClick={onReload}>Refresh Catalog</Button>
        <span className="text-xs text-slate-500">{totalEndpoints.toLocaleString()} endpoints across {filtered.length} controllers</span>
      </div>

      {anomaliesEnv?.data && ((anomaliesEnv.data.duplicatedEndpoints?.length ?? 0) > 0 || (anomaliesEnv.data.portCollisions?.length ?? 0) > 0) ? (
        <NotificationBanner variant="warning">
          Gateway anomaly check flagged {anomaliesEnv.data.duplicatedEndpoints?.length ?? 0} duplicated endpoint(s) and {anomaliesEnv.data.portCollisions?.length ?? 0} port collision(s).
        </NotificationBanner>
      ) : null}

      {filtered.length ? (
        <div className="space-y-3">
          {filtered.slice(0, 60).map((group) => (
            <Card key={group.tag}>
              <CardHeader><CardTitle className="text-sm">{group.tag} ({group.endpoints.length})</CardTitle></CardHeader>
              <CardContent className="space-y-1.5">
                {group.endpoints.map((ep, idx) => (
                  <div key={`${ep.method}-${ep.path}-${idx}`} className="flex flex-wrap items-center justify-between gap-2 rounded border px-3 py-1.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={ep.method === 'DELETE' ? 'danger' : ep.method === 'GET' ? 'success' : 'warning'}>{ep.method}</Badge>
                      <code className="font-mono font-medium">{ep.path}</code>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-slate-500">{ep.handler}</span>
                      <button
                        type="button"
                        className="rounded border px-2 py-0.5 text-[11px] hover:bg-slate-100"
                        onClick={() => {
                          void navigator.clipboard?.writeText(ep.path);
                          setCopiedPath(ep.path);
                          window.setTimeout(() => setCopiedPath(null), 1200);
                        }}
                      >
                        {copiedPath === ep.path ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : <EmptyState title={catalogEnv?.error ? 'The API catalog is unavailable' : 'No API endpoints matched'} description={catalogEnv?.error || 'Try clearing your search or HTTP method filter.'} />}
      {catalogEnv ? <SourceTag source={catalogEnv.source} fetchedAt={catalogEnv.fetchedAt} error={catalogEnv.error} /> : null}
    </div>
  );
}

function LogsAndTracesView({
  logTypes,
  logsEnv,
  statsEnv,
  overview,
  logType,
  logLevel,
  logSearch,
  logLines,
  loading,
  onChangeLogType,
  onChangeLogLevel,
  onChangeLogSearch,
  onChangeLogLines,
  onReload,
}: {
  logTypes: string[];
  logsEnv: TelemetryEnvelope<SystemLogResponse> | null;
  statsEnv: TelemetryEnvelope<SystemStatsResponse> | null;
  overview: PlatformOpsOverviewDto | null;
  logType: string;
  logLevel: string;
  logSearch: string;
  logLines: number;
  loading: boolean;
  onChangeLogType(value: string): void;
  onChangeLogLevel(value: string): void;
  onChangeLogSearch(value: string): void;
  onChangeLogLines(value: number): void;
  onReload(): void;
}) {
  const stats = statsEnv?.data;
  const logs = logsEnv?.data;

  function downloadSanitizedLogs() {
    if (!logs) return;
    void controlCenterApi.recordLogExportAudit(logs.logType, logs.lines.length).catch(() => { /* best effort audit ping */ });
    const blob = new Blob([logs.lines.join('\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mana-${logs.logType.toLowerCase()}-sanitized.log`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-4">
      <NotificationBanner variant="info">
        Log lines are sanitized server-side (tokens, passwords, emails, and phone numbers masked) and restricted strictly to SUPER_ADMIN.
      </NotificationBanner>

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="CPU Load" value={stats ? formatPercent(stats.cpuLoad) : 'Unavailable'} />
        <StatCard label="OS Memory" value={stats ? formatPercent(stats.memoryUsagePercent) : 'Unavailable'} helper={stats ? `${stats.usedMemoryMb} / ${stats.totalMemoryMb} MB` : undefined} />
        <StatCard label="JVM Heap" value={stats ? formatPercent(stats.jvmUsagePercent) : 'Unavailable'} helper={stats ? `${stats.jvmTotalMemoryMb - stats.jvmFreeMemoryMb} / ${stats.jvmMaxMemoryMb} MB` : undefined} />
        <StatCard label="Disk Usage" value={stats ? formatPercent(stats.diskUsagePercent) : 'Unavailable'} helper={stats ? `${stats.usedDiskGb} / ${stats.totalDiskGb} GB` : undefined} />
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex flex-wrap items-center justify-between gap-2">
            <span>Centralized Log Explorer</span>
            <div className="flex flex-wrap gap-2">
              <select aria-label="Log stream" className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs" value={logType} onChange={(e) => onChangeLogType(e.target.value)}>
                {logTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <select aria-label="Severity filter" className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs" value={logLevel} onChange={(e) => onChangeLogLevel(e.target.value)}>
                <option value="">All levels</option>
                <option value="ERROR">ERROR</option>
                <option value="WARN">WARN</option>
                <option value="INFO">INFO</option>
              </select>
              <select aria-label="Line count" className="h-9 rounded-lg border border-slate-300 bg-white px-2.5 text-xs" value={logLines} onChange={(e) => onChangeLogLines(Number(e.target.value))}>
                <option value={100}>100 lines</option>
                <option value={200}>200 lines</option>
                <option value={500}>500 lines</option>
              </select>
              <Input placeholder="Filter keyword or traceId..." value={logSearch} onChange={(e) => onChangeLogSearch(e.target.value)} className="h-9 w-52 text-xs" />
              <Button size="sm" onClick={onReload} disabled={loading}>{loading ? 'Loading…' : 'Fetch'}</Button>
              <Button size="sm" variant="outline" disabled={!logs} onClick={downloadSanitizedLogs}>Export</Button>
            </div>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          <pre className="max-h-96 overflow-auto rounded-lg bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-slate-100">
            {logs ? (logs.lines.length ? logs.lines.join('\n') : 'No matching lines found.') : (logsEnv?.error || 'Logs unavailable.')}
          </pre>
          {logsEnv ? <SourceTag source={logsEnv.source} fetchedAt={logsEnv.fetchedAt} error={logsEnv.error} /> : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle>Failed Request Trace Correlation</CardTitle></CardHeader>
        <CardContent className="space-y-2">
          {overview?.recentFailures.length ? overview.recentFailures.map((f) => (
            <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs">
              <div>
                <p className="font-mono font-semibold">{f.method} {f.path} — {f.statusCode}</p>
                <p className="text-slate-600">{f.errorMessage}</p>
                <p className="font-mono text-[11px] text-slate-500">correlationId={f.correlationId} · {formatLatency(f.latencyMs)}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => { onChangeLogSearch(f.correlationId); onReload(); }}>Trace in Logs</Button>
            </div>
          )) : <p className="text-sm text-slate-500">{overview ? 'No recent 5xx failures recorded.' : 'Failures are unavailable. There may be some that are not shown here.'}</p>}
        </CardContent>
      </Card>
    </div>
  );
}

function OperationsView({
  overviewEnv,
  snapshotEnv,
}: {
  overviewEnv: TelemetryEnvelope<PlatformOpsOverviewDto> | null;
  snapshotEnv: TelemetryEnvelope<PlatformOpsSnapshot> | null;
}) {
  const overview = overviewEnv?.data ?? null;
  const snapshot = snapshotEnv?.data ?? null;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="WebSocket Users"
          value={snapshot && snapshot.wsStats.activeConnections >= 0 ? snapshot.wsStats.activeConnections : overview && overview.activeWebsockets >= 0 ? overview.activeWebsockets : 'Unavailable'}
          helper="Connected STOMP users"
        />
        <StatCard
          label="Outbox Pending / Failed"
          value={snapshot ? `${snapshot.jobStats.pendingOutbox} / ${snapshot.jobStats.failedOutbox}` : 'Unavailable'}
          helper={snapshot ? `Failed (24h): ${snapshot.jobStats.failedLast24h}` : 'Queue stats unavailable'}
        />
        <StatCard
          label="Payments Stalled / Failed"
          value={snapshot ? `${snapshot.paymentHealth.stalledPayments} / ${snapshot.paymentHealth.failedLast24h}` : 'Unavailable'}
          helper={snapshot ? `Pending verifications: ${snapshot.paymentHealth.pendingVerifications}` : 'Payment health unavailable'}
        />
        <StatCard
          label="Notifications Failed (24h)"
          value={snapshot ? snapshot.notificationStats.failedLast24h : overview?.notifications ? overview.notifications.totalFailed : 'Unavailable'}
          helper={snapshot ? `${snapshot.notificationStats.failureRatePct.toFixed(2)}% failure rate` : 'Delivery log unavailable'}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Outbox &amp; Queue Lag</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {overview?.queueLags.length ? overview.queueLags.map((q) => (
              <div key={q.topic} className="flex items-center justify-between rounded border p-2.5 text-xs">
                <div>
                  <p className="font-mono font-semibold">{q.topic}</p>
                  <p className="text-slate-500">Group: {q.consumerGroup} · {q.targetService}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono">Lag: {q.totalLag}</span>
                  <Badge variant={healthBadgeVariant(q.status)}>{q.status}</Badge>
                </div>
              </div>
            )) : <EmptyState title="Queue lag telemetry unavailable" description="No Kafka AdminClient or outbox backlog rows returned." />}
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle>Recent Deployments &amp; Releases</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {snapshot?.recentDeploys.length ? snapshot.recentDeploys.map((d) => (
              <div key={d.id} className="flex flex-wrap items-center justify-between gap-2 rounded border p-2.5 text-xs">
                <div>
                  <p className="font-semibold">{d.serviceName} <span className="font-mono text-slate-500">v{d.version}</span></p>
                  <p className="text-slate-500">{d.environment} · {d.commitSha || '—'} · {formatTimestamp(d.startedAt)}</p>
                </div>
                <Badge variant={healthBadgeVariant(d.status)}>{d.status}</Badge>
              </div>
            )) : overview?.cicdPipelines?.length ? overview.cicdPipelines.map((p, i) => (
              <div key={`${p.pipeline}-${i}`} className="flex items-center justify-between rounded border p-2.5 text-xs">
                <span>{p.pipeline} · {p.deployedEnvironment}</span>
                <Badge variant={healthBadgeVariant(p.status)}>{p.status}</Badge>
              </div>
            )) : <EmptyState title={snapshot || overview ? 'No deployment events recorded' : 'Deployment events are unavailable'} description="Deploy history populates from manacommunity.platform_deploy_events." />}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Background Jobs &amp; Payment Gateways</CardTitle></CardHeader>
        <CardContent className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Scheduled Jobs</p>
            {overview?.backgroundJobs?.length ? overview.backgroundJobs.map((j) => (
              <div key={j.jobName} className="mb-1.5 flex items-center justify-between rounded border p-2 text-xs">
                <span className="font-mono">{j.jobName}</span>
                <Badge variant={healthBadgeVariant(j.status)}>{j.status}</Badge>
              </div>
            )) : <p className="text-xs text-slate-500">Unavailable — attach Spring Scheduler execution registry to populate live job history.</p>}
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase text-slate-500">Payment Gateway SLA</p>
            {overview?.paymentGateways?.length ? overview.paymentGateways.map((pg) => (
              <div key={pg.gateway} className="mb-1.5 flex items-center justify-between rounded border p-2 text-xs">
                <span>{pg.gateway} (P95 {formatLatency(pg.verificationDelayP95Ms)})</span>
                <Badge variant={healthBadgeVariant(pg.status)}>{pg.status}</Badge>
              </div>
            )) : <p className="text-xs text-slate-500">Unavailable — connect live payment gateway webhook latency collector.</p>}
          </div>
        </CardContent>
      </Card>

      <JobExecutionHistoryCard />
    </div>
  );
}
