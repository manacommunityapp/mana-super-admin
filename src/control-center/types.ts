export type HealthStatus = 'UP' | 'DEGRADED' | 'DOWN' | 'UNKNOWN';
export type AlertSeverity = 'CRITICAL' | 'WARNING' | 'INFO';
export type QueueStatus = 'HEALTHY' | 'WARNING' | 'CRITICAL';

export interface TelemetryEnvelope<T> {
  data: T | null;
  source: string;
  fetchedAt: string;
  error: string | null;
}

export interface ServiceHealthDto {
  id: string;
  name: string;
  category: string;
  status: HealthStatus;
  port: number;
  endpoint: string;
  latencyMs: number;
  version: string;
  gitCommit: string;
  errorRatePercent: number;
  uptimeSeconds: number;
  details: string;
  lastChecked: string;
}

export interface FailedRequestDto {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  correlationId: string;
  errorType: string;
  errorMessage: string;
  clientIp: string;
}

export interface QueueLagDto {
  topic: string;
  consumerGroup: string;
  partitions: number;
  totalLag: number;
  consumptionRatePerSec: number;
  status: QueueStatus;
  targetService: string;
}

export interface MigrationStatusDto {
  schemaName: string;
  totalChangeSets: number;
  executedChangeSets: number;
  pendingChangeSets: number;
  latestChangeSetId: string;
  latestAuthor: string;
  lastExecutedAt: string | null;
  status: string;
}

export interface IncidentAlertDto {
  id: string;
  severity: AlertSeverity;
  title: string;
  message: string;
  sourceService: string;
  triggeredAt: string;
  acknowledged: boolean;
  acknowledgedBy?: string | null;
}

export interface SystemClusterMetricsDto {
  cpuLoadPercent: number;
  totalMemoryMb: number;
  usedMemoryMb: number;
  memoryPercent: number;
  totalDiskGb: number;
  usedDiskGb: number;
  diskPercent: number;
  jvmUsedMemoryMb: number;
  jvmMaxMemoryMb: number;
  jvmPercent: number;
  activeThreads: number;
  uptimeSeconds: number;
  totalRequestsTracked: number;
  totalFailedRequests: number;
  overallErrorRate: number;
  avgLatencyMs?: number | null;
  p50LatencyMs?: number | null;
  p95LatencyMs?: number | null;
  p99LatencyMs?: number | null;
  latencySampleCount?: number;
}

export interface FailedNotificationSummaryDto {
  totalFailed: number;
  failedLast1h: number;
  byChannel: Array<{
    channel: string;
    failed: number;
    total: number;
    failureRate: number;
  }>;
  lastFailureAt: string | null;
}

export interface WebSocketHealthDto {
  activeConnections: number;
  peakConnectionsLast1h: number;
  disconnectsLast1h: number;
  messageErrorRate: number;
  avgSessionDurationSeconds: number;
  status: HealthStatus;
}

export interface BackgroundJobStatusDto {
  jobName: string;
  cronExpression: string;
  status: string;
  lastRunAt: string | null;
  lastSuccessAt?: string | null;
  lastFailureAt?: string | null;
  failureCountLast24h: number;
  avgDurationMs: number;
  nextScheduledAt: string | null;
  lastErrorMessage?: string | null;
}

export interface CicdPipelineStatusDto {
  pipeline: string;
  status: string;
  branch: string;
  commitSha: string;
  triggeredBy: string;
  startedAt: string | null;
  finishedAt: string | null;
  durationSeconds: number | null;
  deployedEnvironment: string;
}

export interface PaymentGatewayHealthDto {
  gateway: string;
  status: HealthStatus;
  verificationDelayP95Ms: number;
  successRate: number;
  failureCount: number;
  avgResponseMs: number;
}

export interface TenantHealthSummaryDto {
  totalTenants: number;
  healthyTenants: number;
  degradedTenants: number;
  offlineTenants: number;
  pendingOnboarding: number;
  onboardingCompletedLast7Days: number;
}

export interface DatabaseConnectionPoolDto {
  poolName: string;
  activeConnections: number;
  idleConnections: number;
  maxPoolSize: number;
  pendingAcquire: number;
  avgAcquireTimeMs: number;
  status: string;
}

export interface PlatformOpsOverviewDto {
  generatedAt: string;
  overallStatus: HealthStatus;
  uptimeSeconds: number;
  activeWebsockets: number;
  failedRequestsTotal: number;
  clusterMetrics: SystemClusterMetricsDto;
  services: ServiceHealthDto[];
  recentFailures: FailedRequestDto[];
  queueLags: QueueLagDto[];
  migrations: MigrationStatusDto[];
  activeIncidents: IncidentAlertDto[];
  notifications?: FailedNotificationSummaryDto | null;
  webSocketHealth?: WebSocketHealthDto | null;
  backgroundJobs?: BackgroundJobStatusDto[];
  cicdPipelines?: CicdPipelineStatusDto[];
  paymentGateways?: PaymentGatewayHealthDto[];
  tenantHealth?: TenantHealthSummaryDto | null;
  databasePools?: DatabaseConnectionPoolDto[];
  telemetryNotes?: string[];
}

export interface PlatformOpsSnapshot {
  capturedAt: string;
  apiHealth: {
    overallStatus: string;
    avgLatencyMs: number;
    p95LatencyMs: number;
    p99LatencyMs: number;
    errorRatePct: number;
    requestsPerMin: number;
  };
  jobStats: {
    scheduledJobCount: number;
    failedLast24h: number;
    pendingOutbox: number;
    failedOutbox: number;
  };
  dbPool: {
    activeConnections: number;
    idleConnections: number;
    maxPoolSize: number;
    waitingThreads: number;
    avgAcquireMs: number;
  };
  notificationStats: {
    sentLast24h: number;
    failedLast24h: number;
    failureRatePct: number;
    failedByChannel: Record<string, number>;
  };
  paymentHealth: {
    pendingVerifications: number;
    avgVerificationDelayMin: number;
    stalledPayments: number;
    failedLast24h: number;
  };
  wsStats: {
    activeConnections: number;
    messagesPerMin: number;
  };
  storageStats: {
    diskUsedGb: number;
    diskTotalGb: number;
    diskUsedPct: number;
  };
  recentDeploys: Array<{
    id: number;
    serviceName: string;
    version: string;
    environment: string;
    status: string;
    commitSha: string | null;
    deployedBy: string | null;
    startedAt: string;
    finishedAt: string | null;
  }>;
  openAlerts: Array<{
    id: number;
    alertType: string;
    severity: string;
    title: string;
    description: string;
    communityId: number | null;
    metricValue: number | null;
    thresholdValue: number | null;
    createdAt: string;
  }>;
  securityIncidents: Array<{
    incidentId: number;
    category: string;
    actorId: number | null;
    description: string;
    occurredAt: string;
  }>;
  tenantHealth: Array<{
    communityId: number;
    communityName: string;
    status: string;
    residentCount: number;
    openIssues: number;
    lastActiveAt: string | null;
  }>;
}

export interface DbColumnMetadata {
  name: string;
  dataType: string;
  nullable: boolean;
  defaultValue: string | null;
  primaryKey: boolean;
  unique: boolean;
  foreignKeyTarget: string | null;
}

export interface DbRelationshipEdge {
  constraintName: string;
  sourceTable: string;
  sourceColumn: string;
  targetTable: string;
  targetColumn: string;
}

export interface DetailedDbTableSchema {
  name: string;
  module: string;
  estimatedRowCount: number | null;
  totalSizeBytes: number | null;
  columns: DbColumnMetadata[];
  indexes: string[];
}

export interface DetailedDbSchemaResponse {
  schemaName: string;
  capturedAt: string;
  tableCount: number;
  relationshipCount: number;
  tables: DetailedDbTableSchema[];
  relationships: DbRelationshipEdge[];
  warnings: string[];
}

export interface BasicTableSchema {
  name: string;
  columns: string[];
}

export interface MigrationHistoryResponse {
  available: boolean;
  message: string;
  totalExecuted: number;
  recentMigrations: Array<{
    id: string;
    author: string;
    filename: string;
    executedAt: string | null;
    execType: string | null;
    description: string | null;
  }>;
}

export interface DatabasePerformanceResponse {
  capturedAt: string;
  connectionStates: Array<{ state: string; count: number }>;
  slowQueriesAvailable: boolean;
  slowQueriesNote: string;
  slowQueries: Array<{
    calls: number;
    meanExecTimeMs: number;
    totalExecTimeMs: number;
    rows: number;
    queryPreview: string;
  }>;
  activeLocks: Array<{
    pid: number;
    lockType: string;
    mode: string;
    granted: boolean;
    relation: string;
    state: string;
  }>;
  indexUsage: Array<{
    tableName: string;
    indexName: string;
    scans: number;
    tuplesRead: number;
    sizeBytes: number;
  }>;
  warnings: string[];
}

export interface ApiEndpoint {
  method: string;
  path: string;
  handler: string;
}

export interface ApiGroup {
  tag: string;
  endpoints: ApiEndpoint[];
}

export interface SystemLogResponse {
  lines: string[];
  logFilePath: string;
  fileSizeKb: number;
  totalLinesReturned: number;
  logType: string;
}

export interface SystemStatsResponse {
  cpuLoad: number;
  totalMemoryMb: number;
  freeMemoryMb: number;
  usedMemoryMb: number;
  memoryUsagePercent: number;
  totalDiskGb: number;
  freeDiskGb: number;
  usedDiskGb: number;
  diskUsagePercent: number;
  jvmFreeMemoryMb: number;
  jvmTotalMemoryMb: number;
  jvmMaxMemoryMb: number;
  jvmUsagePercent: number;
  uptimeSeconds: number;
  activeThreads: number;
}

export interface GatewayServiceInventoryEntry {
  serviceId?: string;
  owningService?: string;
  owningTeam?: string;
  ownerEmail?: string;
  apiVersion?: string;
  devPort?: number;
  routeId?: string;
  predicates?: string[];
  dependencies?: string[];
  databaseOwnership?: {
    databaseName?: string;
    databaseType?: string;
    primaryEntities?: string[];
  };
  requiredVerification?: string;
  [key: string]: unknown;
}

export interface GatewayAnomalyReport {
  duplicatedEndpoints?: unknown[];
  portCollisions?: unknown[];
  orphanedRoutes?: unknown[];
  [key: string]: unknown;
}

export interface ModuleCatalogResponse {
  version: string;
  modules: Array<{
    key: string;
    label: string;
    category: string;
    sortOrder: number;
    parentModuleKey: string | null;
    aliases: string[];
  }>;
}

export interface ManaBuddyDiagnostic {
  id: string;
  severity: AlertSeverity;
  title: string;
  observedEvidence: string[];
  unavailableSignals: string[];
  recommendedChecks: string[];
}

export interface TenantFeatureFlagDto {
  id?: number;
  flagKey: string;
  ringStage?: string | null;
  rolloutBps?: number | null;
  shadowMode?: boolean | null;
  blockRushHours?: boolean | null;
  autoRolledBack?: boolean | null;
  lastUpdatedAt?: string | null;
  [key: string]: unknown;
}

export interface WebhookInboxRow {
  id: number;
  provider?: string | null;
  eventType?: string | null;
  status?: string | null;
  attemptCount?: number | null;
  lastError?: string | null;
  receivedAt?: string | null;
  [key: string]: unknown;
}

export interface GovernanceListResponse<T> {
  available: boolean;
  message: string;
  items: T[];
}

export interface JobExecutionRow {
  id: number;
  job_name: string;
  cron_expression?: string | null;
  status: string;
  duration_ms?: number | null;
  idempotent?: boolean | null;
  triggered_by?: string | null;
  error_message?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface ChangeRequestRow {
  id: number;
  request_type: string;
  target_key: string;
  summary: string;
  status: string;
  requested_by: string;
  requested_at?: string | null;
  reviewed_by?: string | null;
  reviewed_at?: string | null;
  review_note?: string | null;
}

export interface BackupHistoryRow {
  id: number;
  backup_type: string;
  target_name: string;
  status: string;
  size_bytes?: number | null;
  storage_ref?: string | null;
  started_at?: string | null;
  finished_at?: string | null;
}

export interface RestoreTestRow {
  id: number;
  backup_id?: number | null;
  environment: string;
  status: string;
  measured_rto_seconds?: number | null;
  measured_rpo_seconds?: number | null;
  verified_by?: string | null;
  notes?: string | null;
  tested_at?: string | null;
}

export interface ApplicationRuntimeInfo {
  service: string;
  version: string;
  branch: string;
  commit: string;
  javaVersion: string;
  activeProfiles: string[];
  uptimeSeconds: number;
  capturedAt: string;
}

export interface PaymentOpsSummary {
  available: boolean;
  message?: string;
  capturedAt?: string;
  byStatusLast30Days: Array<{ status: string; order_count: number; total_amount: number }>;
  attentionOrders: Array<{ id: number; reference_type?: string; amount?: number; status: string; created_at?: string }>;
}

export type ControlCenterTab =
  | 'overview'
  | 'map'
  | 'modules'
  | 'tenants'
  | 'database'
  | 'apis'
  | 'logs'
  | 'operations'
  | 'integrations'
  | 'configuration'
  | 'governance'
  | 'payments'
  | 'recovery';

export interface TopologyNode {
  id: string;
  label: string;
  layer: 'edge' | 'gateway' | 'core' | 'domain' | 'infra';
  status: HealthStatus;
  port?: number;
  latencyMs?: number;
  errorRatePercent?: number;
  version?: string;
  details: string;
  dependencies: string[];
  source: 'ops' | 'gateway';
}
