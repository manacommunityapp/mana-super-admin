import { api } from '../lib/api';
import type {
  ApiGroup,
  ApplicationRuntimeInfo,
  BackupHistoryRow,
  BasicTableSchema,
  ChangeRequestRow,
  DatabasePerformanceResponse,
  DetailedDbSchemaResponse,
  GatewayAnomalyReport,
  GatewayServiceInventoryEntry,
  GovernanceListResponse,
  JobExecutionRow,
  MigrationHistoryResponse,
  ModuleCatalogResponse,
  PaymentOpsSummary,
  PlatformOpsOverviewDto,
  PlatformOpsSnapshot,
  RestoreTestRow,
  ServiceHealthDto,
  SystemLogResponse,
  SystemStatsResponse,
  TelemetryEnvelope,
  TenantFeatureFlagDto,
  WebhookInboxRow,
} from './types';

function messageOf(cause: unknown): string {
  return cause instanceof Error ? cause.message : 'Telemetry endpoint unavailable.';
}

async function fetchEnvelope<T>(source: string, loader: () => Promise<T>): Promise<TelemetryEnvelope<T>> {
  const fetchedAt = new Date().toISOString();
  try {
    const data = await loader();
    return { data, source, fetchedAt, error: null };
  } catch (cause) {
    return { data: null, source, fetchedAt, error: messageOf(cause) };
  }
}

function gatewayRootUrl(): string {
  const base = (import.meta.env.VITE_API_BASE_URL as string | undefined) || '/api';
  const trimmed = base.replace(/\/+$/, '');
  return trimmed.endsWith('/api') ? trimmed.slice(0, -4) || '' : trimmed;
}

async function fetchGatewayJson<T>(path: string): Promise<T> {
  const url = `${gatewayRootUrl()}${path}`;
  const request = () => fetch(url, { credentials: 'include', headers: { Accept: 'application/json' } });
  let response = await request();
  if (response.status === 401) {
    // These addresses are outside /api. Any request through the shared client renews an expired sign-in.
    await api.get('/users/me');
    response = await request();
  }
  if (!response.ok) {
    throw new Error(`Gateway returned HTTP ${response.status}`);
  }
  return (await response.json()) as T;
}

export const controlCenterApi = {
  getOpsOverview: () =>
    fetchEnvelope<PlatformOpsOverviewDto>('GET /api/admin/ops/overview', () =>
      api.get<PlatformOpsOverviewDto>('/admin/ops/overview'),
    ),

  probeServicesNow: () =>
    fetchEnvelope<ServiceHealthDto[]>('POST /api/admin/ops/probe', () =>
      api.post<ServiceHealthDto[]>('/admin/ops/probe'),
    ),

  acknowledgeIncident: (incidentId: string) =>
    api.post<{ incidentId: string; acknowledged: boolean; by: string }>(
      `/admin/ops/incidents/${encodeURIComponent(incidentId)}/acknowledge`,
    ),

  getOpsSnapshot: () =>
    fetchEnvelope<PlatformOpsSnapshot>('GET /api/platform/ops/snapshot', () =>
      api.get<PlatformOpsSnapshot>('/platform/ops/snapshot'),
    ),

  resolvePlatformAlert: (alertId: number) =>
    api.post<void>(`/platform/ops/alerts/${alertId}/resolve`),

  getDetailedDbSchema: () =>
    fetchEnvelope<DetailedDbSchemaResponse>('GET /api/admin/db-schema/detailed', () =>
      api.get<DetailedDbSchemaResponse>('/admin/db-schema/detailed'),
    ),

  getBasicDbSchema: () =>
    fetchEnvelope<BasicTableSchema[]>('GET /api/admin/db-schema', () =>
      api.get<BasicTableSchema[]>('/admin/db-schema'),
    ),

  getMigrationHistory: () =>
    fetchEnvelope<MigrationHistoryResponse>('GET /api/admin/db-schema/migrations', () =>
      api.get<MigrationHistoryResponse>('/admin/db-schema/migrations'),
    ),

  getDatabasePerformance: () =>
    fetchEnvelope<DatabasePerformanceResponse>('GET /api/admin/db-schema/performance', () =>
      api.get<DatabasePerformanceResponse>('/admin/db-schema/performance'),
    ),

  getApiCatalog: () =>
    fetchEnvelope<ApiGroup[]>('GET /api/admin/api-catalog', () =>
      api.get<ApiGroup[]>('/admin/api-catalog'),
    ),

  getLogTypes: () =>
    fetchEnvelope<string[]>('GET /api/admin/log-types', () =>
      api.get<string[]>('/admin/log-types'),
    ),

  getLogs: (params: { lines: number; level?: string; search?: string; logType: string }) => {
    const query = new URLSearchParams({ lines: String(params.lines), logType: params.logType });
    if (params.level) query.set('level', params.level);
    if (params.search?.trim()) query.set('search', params.search.trim());
    return fetchEnvelope<SystemLogResponse>(`GET /api/admin/logs?${query.toString()}`, () =>
      api.get<SystemLogResponse>(`/admin/logs?${query.toString()}`),
    );
  },

  getSystemStats: () =>
    fetchEnvelope<SystemStatsResponse>('GET /api/admin/system-stats', () =>
      api.get<SystemStatsResponse>('/admin/system-stats'),
    ),

  getModuleCatalog: () =>
    fetchEnvelope<ModuleCatalogResponse>('GET /api/community-modules/catalog', () =>
      api.get<ModuleCatalogResponse>('/community-modules/catalog'),
    ),

  getGatewayInventory: () =>
    fetchEnvelope<Record<string, GatewayServiceInventoryEntry>>('GET /gateway/routes/inventory', () =>
      fetchGatewayJson<Record<string, GatewayServiceInventoryEntry>>('/gateway/routes/inventory'),
    ),

  getGatewayDependencies: () =>
    fetchEnvelope<Record<string, string[]>>('GET /gateway/routes/dependencies', () =>
      fetchGatewayJson<Record<string, string[]>>('/gateway/routes/dependencies'),
    ),

  getGatewayAnomalies: () =>
    fetchEnvelope<GatewayAnomalyReport>('GET /gateway/routes/anomalies', () =>
      fetchGatewayJson<GatewayAnomalyReport>('/gateway/routes/anomalies'),
    ),

  getIntegrationHealth: () =>
    fetchEnvelope<Record<string, unknown>>('GET /api/v1/integrations/health', () =>
      api.get<Record<string, unknown>>('/v1/integrations/health'),
    ),

  listWebhookInbox: (status = 'FAILED') =>
    fetchEnvelope<WebhookInboxRow[]>(`GET /api/v1/integrations/webhooks/inbox?status=${status}`, () =>
      api.get<WebhookInboxRow[]>(`/v1/integrations/webhooks/inbox?status=${encodeURIComponent(status)}`),
    ),

  replayWebhook: (id: number) =>
    api.post<{ id: number; replayed: boolean }>(`/v1/integrations/webhooks/inbox/${id}/replay`),

  retryFailedWebhooks: () =>
    api.post<{ retriedAndProcessed: number }>('/v1/integrations/webhooks/retry-failed'),

  listFeatureFlags: () =>
    fetchEnvelope<TenantFeatureFlagDto[]>('GET /api/v1/release/flags', () =>
      api.get<TenantFeatureFlagDto[]>('/v1/release/flags'),
    ),

  configureFeatureFlag: (payload: {
    flagKey: string;
    ringStage: string;
    rolloutBps: number;
    shadowMode: boolean;
    blockRushHours: boolean;
  }) => api.post<TenantFeatureFlagDto>('/v1/release/flags', payload),

  recordLogExportAudit: (logType: string, lineCount: number) =>
    api.post<{ recorded: boolean }>('/admin/logs/export-audit', { logType, lineCount }),

  listJobExecutions: () =>
    fetchEnvelope<GovernanceListResponse<JobExecutionRow>>('GET /api/v1/platform/governance/jobs', () =>
      api.get<GovernanceListResponse<JobExecutionRow>>('/v1/platform/governance/jobs'),
    ),

  retryJobExecution: (id: number) =>
    api.post<{ jobId: number; jobName: string; succeeded: boolean }>(`/v1/platform/governance/jobs/${id}/retry`),

  listChangeRequests: () =>
    fetchEnvelope<GovernanceListResponse<ChangeRequestRow>>('GET /api/v1/platform/governance/change-requests', () =>
      api.get<GovernanceListResponse<ChangeRequestRow>>('/v1/platform/governance/change-requests'),
    ),

  createChangeRequest: (payload: { requestType: string; targetKey: string; summary: string; payloadJson?: string }) =>
    api.post<{ id: number; status: string }>('/v1/platform/governance/change-requests', payload),

  reviewChangeRequest: (id: number, decision: 'APPROVED' | 'REJECTED', reviewNote?: string) =>
    api.post<{ id: number; status: string }>(`/v1/platform/governance/change-requests/${id}/review`, { decision, reviewNote }),

  listBackups: () =>
    fetchEnvelope<GovernanceListResponse<BackupHistoryRow>>('GET /api/v1/platform/governance/backups', () =>
      api.get<GovernanceListResponse<BackupHistoryRow>>('/v1/platform/governance/backups'),
    ),

  listRestoreTests: () =>
    fetchEnvelope<GovernanceListResponse<RestoreTestRow>>('GET /api/v1/platform/governance/restore-tests', () =>
      api.get<GovernanceListResponse<RestoreTestRow>>('/v1/platform/governance/restore-tests'),
    ),

  getApplicationRuntime: () =>
    fetchEnvelope<ApplicationRuntimeInfo>('GET /api/v1/platform/governance/applications', () =>
      api.get<ApplicationRuntimeInfo>('/v1/platform/governance/applications'),
    ),

  getPaymentOpsSummary: () =>
    fetchEnvelope<PaymentOpsSummary>('GET /api/v1/platform/governance/payments/summary', () =>
      api.get<PaymentOpsSummary>('/v1/platform/governance/payments/summary'),
    ),
};
