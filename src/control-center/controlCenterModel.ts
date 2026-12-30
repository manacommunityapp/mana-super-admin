import type {
  ApiGroup,
  DetailedDbSchemaResponse,
  DetailedDbTableSchema,
  DbRelationshipEdge,
  GatewayServiceInventoryEntry,
  HealthStatus,
  ManaBuddyDiagnostic,
  PlatformOpsOverviewDto,
  PlatformOpsSnapshot,
  ServiceHealthDto,
  TopologyNode,
} from './types';

export function healthBadgeVariant(status?: string | null): 'success' | 'warning' | 'danger' | 'default' {
  const normalized = (status ?? 'UNKNOWN').toUpperCase();
  if (normalized === 'UP' || normalized === 'HEALTHY' || normalized === 'ACTIVE' || normalized === 'SUCCESS' || normalized === 'SUCCEEDED' || normalized === 'UP_TO_DATE') {
    return 'success';
  }
  if (normalized === 'DEGRADED' || normalized === 'WARNING' || normalized === 'PENDING' || normalized === 'RUNNING') {
    return 'warning';
  }
  if (normalized === 'DOWN' || normalized === 'CRITICAL' || normalized === 'FAILED' || normalized === 'ERROR' || normalized === 'FAILING' || normalized === 'OFFLINE') {
    return 'danger';
  }
  return 'default';
}

export function healthBorderClass(status: HealthStatus): string {
  switch (status) {
    case 'UP':
      return 'border-emerald-500/40 bg-emerald-500/10';
    case 'DEGRADED':
      return 'border-amber-500/40 bg-amber-500/10';
    case 'DOWN':
      return 'border-rose-500/40 bg-rose-500/10';
    default:
      return 'border-[var(--border)] bg-[var(--mana-bg-subtle)]';
  }
}

export function formatLatency(ms?: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return 'Unavailable';
  return `${Math.round(ms)} ms`;
}

export function formatPercent(value?: number | null): string {
  if (value === null || value === undefined || value < 0 || Number.isNaN(value)) return 'Unavailable';
  return `${value.toFixed(1)}%`;
}

export function formatUptime(seconds?: number | null): string {
  if (seconds === null || seconds === undefined || seconds < 0) return 'Unavailable';
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const mins = Math.floor((seconds % 3600) / 60);
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins}m`;
}

export function formatBytes(bytes?: number | null): string {
  if (bytes === null || bytes === undefined || bytes < 0) return 'Unavailable';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

export function formatTimestamp(value?: string | null): string {
  if (!value) return 'Unavailable';
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString();
}

export function summarizeServices(services: ServiceHealthDto[]) {
  const counts = { total: services.length, up: 0, degraded: 0, down: 0, unknown: 0 };
  for (const svc of services) {
    if (svc.status === 'UP') counts.up++;
    else if (svc.status === 'DEGRADED') counts.degraded++;
    else if (svc.status === 'DOWN') counts.down++;
    else counts.unknown++;
  }
  return counts;
}

export function filterApiCatalog(groups: ApiGroup[], query: string, methodFilter: string): ApiGroup[] {
  const q = query.trim().toLowerCase();
  const method = methodFilter.toUpperCase();
  return groups
    .map((group) => {
      const endpoints = group.endpoints.filter((ep) => {
        if (method !== 'ALL' && ep.method.toUpperCase() !== method) return false;
        if (!q) return true;
        return (
          group.tag.toLowerCase().includes(q) ||
          ep.path.toLowerCase().includes(q) ||
          ep.handler.toLowerCase().includes(q) ||
          ep.method.toLowerCase().includes(q)
        );
      });
      return { ...group, endpoints };
    })
    .filter((group) => group.endpoints.length > 0);
}

export function filterDetailedSchema(
  schema: DetailedDbSchemaResponse,
  moduleFilter: string,
  query: string,
) {
  const q = query.trim().toLowerCase();
  const tables = schema.tables.filter((t) => {
    if (moduleFilter !== 'ALL' && t.module !== moduleFilter) return false;
    if (!q) return true;
    return (
      t.name.toLowerCase().includes(q) ||
      t.module.toLowerCase().includes(q) ||
      t.columns.some((c) => c.name.toLowerCase().includes(q) || c.dataType.toLowerCase().includes(q))
    );
  });
  const tableNames = new Set(tables.map((t) => t.name));
  const relationships = schema.relationships.filter(
    (rel) => tableNames.has(rel.sourceTable) || tableNames.has(rel.targetTable),
  );
  return { tables, relationships };
}

export function buildTopologyNodes(
  services: ServiceHealthDto[],
  dependencies: Record<string, string[]> | null,
  inventory: Record<string, GatewayServiceInventoryEntry> | null,
): TopologyNode[] {
  const nodes: TopologyNode[] = [
    {
      id: 'clients-web-mobile',
      label: 'Web Portals & Mobile Apps',
      layer: 'edge',
      status: 'UNKNOWN',
      details: '9 React portals + Expo mobile apps (client telemetry not attached).',
      dependencies: ['nginx-gateway'],
      source: 'gateway',
    },
  ];

  const byId = new Set<string>();
  for (const svc of services) {
    byId.add(svc.id);
    let layer: TopologyNode['layer'] = 'domain';
    if (svc.id.includes('gateway')) layer = 'gateway';
    else if (svc.category === 'CORE') layer = 'core';
    else if (svc.category === 'INFRASTRUCTURE') layer = 'infra';

    nodes.push({
      id: svc.id,
      label: svc.name,
      layer,
      status: svc.status,
      port: svc.port,
      latencyMs: svc.latencyMs,
      errorRatePercent: svc.errorRatePercent,
      version: svc.version,
      details: svc.details,
      dependencies: dependencies?.[svc.id] ?? (layer === 'gateway' ? ['core-service'] : layer === 'core' ? ['postgres-db', 'redis-cache', 'kafka-cluster'] : []),
      source: 'ops',
    });
  }

  if (inventory) {
    for (const [key, entry] of Object.entries(inventory)) {
      if (byId.has(key)) continue;
      nodes.push({
        id: key,
        label: String(entry.owningService || key),
        layer: key.includes('gateway') ? 'gateway' : 'domain',
        status: 'UNKNOWN',
        port: typeof entry.devPort === 'number' ? entry.devPort : undefined,
        version: typeof entry.apiVersion === 'string' ? entry.apiVersion : undefined,
        details: entry.requiredVerification ? String(entry.requiredVerification) : 'Registered in gateway route inventory (live probe not executed).',
        dependencies: dependencies?.[key] ?? (Array.isArray(entry.dependencies) ? entry.dependencies.map(String) : []),
        source: 'gateway',
      });
    }
  }

  return nodes;
}

/**
 * Generates honest, evidence-backed diagnostics for Mana Buddy Operations Assistant.
 * Never reports healthy status when underlying telemetry is unavailable or UNKNOWN.
 */
export function generateManaBuddyDiagnostics(
  overview: PlatformOpsOverviewDto | null,
  snapshot: PlatformOpsSnapshot | null,
): ManaBuddyDiagnostic[] {
  const diagnostics: ManaBuddyDiagnostic[] = [];
  const unavailableSignals: string[] = [];

  if (!overview) {
    unavailableSignals.push('GET /api/admin/ops/overview did not return data.');
  }
  if (!snapshot) {
    unavailableSignals.push('GET /api/platform/ops/snapshot did not return data.');
  }

  if (overview) {
    const downServices = overview.services.filter((s) => s.status === 'DOWN');
    const degradedServices = overview.services.filter((s) => s.status === 'DEGRADED');
    const unknownServices = overview.services.filter((s) => s.status === 'UNKNOWN');

    if (downServices.length > 0) {
      diagnostics.push({
        id: 'svc-down',
        severity: 'CRITICAL',
        title: `${downServices.length} probed service(s) unreachable`,
        observedEvidence: downServices.map((s) => `${s.name} (port ${s.port}): ${s.details}`),
        unavailableSignals: [],
        recommendedChecks: [
          'Verify container/process liveness and port bindings.',
          'Check API Gateway circuit breaker and recent deployment history.',
          'Inspect ERROR logs filtered by service name.',
        ],
      });
    }

    if (degradedServices.length > 0) {
      diagnostics.push({
        id: 'svc-degraded',
        severity: 'WARNING',
        title: `${degradedServices.length} service(s) reporting degraded health`,
        observedEvidence: degradedServices.map((s) => `${s.name}: ${s.details} (${formatLatency(s.latencyMs)})`),
        unavailableSignals: [],
        recommendedChecks: [
          'Review upstream HTTP error responses and timeout thresholds.',
          'Check database connection pool utilization and slow queries.',
        ],
      });
    }

    const metrics = overview.clusterMetrics;
    if (metrics.overallErrorRate > 1.0 && metrics.totalRequestsTracked > 0) {
      diagnostics.push({
        id: 'error-rate',
        severity: metrics.overallErrorRate > 5.0 ? 'CRITICAL' : 'WARNING',
        title: `Elevated 5xx error rate (${metrics.overallErrorRate.toFixed(2)}%)`,
        observedEvidence: [
          `${metrics.totalFailedRequests} failed out of ${metrics.totalRequestsTracked} tracked requests.`,
          `P95 latency: ${formatLatency(metrics.p95LatencyMs)} (${metrics.latencySampleCount ?? 0} samples).`,
        ],
        unavailableSignals: [],
        recommendedChecks: [
          'Open Logs & Traces to inspect correlation IDs for recent 5xx failures.',
          'Check whether errors spike immediately after a recorded deployment.',
        ],
      });
    }

    if (unknownServices.length > 0) {
      unavailableSignals.push(
        `${unknownServices.length} service(s) lack live probe telemetry: ${unknownServices.map((s) => s.name).join(', ')}.`,
      );
    }
    if (overview.telemetryNotes?.length) {
      unavailableSignals.push(...overview.telemetryNotes);
    }
  }

  if (snapshot) {
    if (snapshot.dbPool.maxPoolSize > 0) {
      const pct = (snapshot.dbPool.activeConnections / snapshot.dbPool.maxPoolSize) * 100;
      if (pct >= 75) {
        diagnostics.push({
          id: 'db-pool-pressure',
          severity: pct >= 90 ? 'CRITICAL' : 'WARNING',
          title: `Database connection pool utilization at ${pct.toFixed(1)}%`,
          observedEvidence: [
            `Active ${snapshot.dbPool.activeConnections}/${snapshot.dbPool.maxPoolSize}, Waiting ${snapshot.dbPool.waitingThreads}.`,
          ],
          unavailableSignals: [],
          recommendedChecks: [
            'Inspect long-running transactions and missing indexes in Database Explorer.',
            'Review Hikari max pool size vs PostgreSQL max_connections.',
          ],
        });
      }
    }

    if (snapshot.jobStats.failedOutbox > 0) {
      diagnostics.push({
        id: 'outbox-failures',
        severity: 'WARNING',
        title: `${snapshot.jobStats.failedOutbox} failed outbox event(s) require attention`,
        observedEvidence: [
          `Failed (24h): ${snapshot.jobStats.failedLast24h}, Pending: ${snapshot.jobStats.pendingOutbox}.`,
        ],
        unavailableSignals: [],
        recommendedChecks: [
          'Check notification provider health and dead-letter queues.',
          'Confirm idempotency before retrying failed financial or order events.',
        ],
      });
    }

    if (snapshot.apiHealth.overallStatus === 'UNAVAILABLE') {
      unavailableSignals.push('Persisted API latency history (platform_metrics_history) has no recent samples.');
    }
    if (snapshot.openAlerts.length > 0) {
      diagnostics.push({
        id: 'open-alerts',
        severity: 'WARNING',
        title: `${snapshot.openAlerts.length} unresolved platform alert(s)`,
        observedEvidence: snapshot.openAlerts.slice(0, 5).map((a) => `[${a.severity}] ${a.title}`),
        unavailableSignals: [],
        recommendedChecks: [
          'Review and resolve acknowledged alerts in the Command Center.',
        ],
      });
    }
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      id: 'no-active-alerts',
      severity: 'INFO',
      title: unavailableSignals.length > 0
        ? 'No critical issues in available telemetry (coverage incomplete)'
        : 'No critical issues detected in connected telemetry',
      observedEvidence: overview
        ? [`Checked ${overview.services.length} services at ${formatTimestamp(overview.generatedAt)}.`]
        : ['Waiting for first telemetry response.'],
      unavailableSignals,
      recommendedChecks: unavailableSignals.length > 0
        ? ['Connect missing telemetry exporters before treating platform status as fully healthy.']
        : ['Continue monitoring scheduled refreshes and alert rules.'],
    });
  } else if (unavailableSignals.length > 0) {
    diagnostics.push({
      id: 'coverage-gaps',
      severity: 'INFO',
      title: 'Telemetry coverage gaps detected',
      observedEvidence: [],
      unavailableSignals,
      recommendedChecks: [
        'Wire Prometheus/Grafana, Redis health, Kafka AdminClient, and Loki exporters to close blind spots.',
      ],
    });
  }

  return diagnostics;
}

export interface PositionedNode<T> {
  item: T;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PositionedEdge {
  id: string;
  sourceId: string;
  targetId: string;
  label?: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Deterministic layered layout for the interactive SVG Architecture Map (no external graph lib required). */
export function computeTopologyLayout(nodes: TopologyNode[]) {
  const layerOrder: TopologyNode['layer'][] = ['edge', 'gateway', 'core', 'domain', 'infra'];
  const nodeW = 196;
  const nodeH = 58;
  const gapX = 28;
  const layerGapY = 112;
  const padX = 28;
  const padY = 24;

  const grouped = layerOrder.map((layer) => nodes.filter((n) => n.layer === layer));
  const maxRow = Math.max(1, ...grouped.map((g) => Math.min(g.length, 4)));
  const canvasWidth = Math.max(780, maxRow * nodeW + Math.max(0, maxRow - 1) * gapX + padX * 2);

  const positioned: PositionedNode<TopologyNode>[] = [];
  const byId = new Map<string, PositionedNode<TopologyNode>>();
  let curY = padY;

  for (const row of grouped) {
    if (row.length === 0) continue;
    const cols = Math.min(row.length, 4);
    const totalRows = Math.ceil(row.length / cols);
    for (let r = 0; r < totalRows; r++) {
      const slice = row.slice(r * cols, (r + 1) * cols);
      const rowWidth = slice.length * nodeW + Math.max(0, slice.length - 1) * gapX;
      const startX = (canvasWidth - rowWidth) / 2;
      slice.forEach((item, idx) => {
        const pn: PositionedNode<TopologyNode> = {
          item,
          x: startX + idx * (nodeW + gapX),
          y: curY,
          width: nodeW,
          height: nodeH,
        };
        positioned.push(pn);
        byId.set(item.id, pn);
      });
      curY += r < totalRows - 1 ? nodeH + 22 : layerGapY;
    }
  }

  const edges: PositionedEdge[] = [];
  const seen = new Set<string>();
  for (const pn of positioned) {
    for (const dep of pn.item.dependencies) {
      const target = byId.get(dep);
      if (!target || target.item.id === pn.item.id) continue;
      const key = `${pn.item.id}->${target.item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      edges.push({
        id: key,
        sourceId: pn.item.id,
        targetId: target.item.id,
        x1: pn.x + pn.width / 2,
        y1: pn.y + pn.height,
        x2: target.x + target.width / 2,
        y2: target.y,
      });
    }
  }

  return { width: canvasWidth, height: Math.max(260, curY + padY), nodes: positioned, edges };
}

/** Deterministic grid layout for the interactive SVG ER Relationship Graph. */
export function computeErGraphLayout(tables: DetailedDbTableSchema[], relationships: DbRelationshipEdge[], maxTables = 18) {
  const shown = tables.slice(0, maxTables);
  const shownSet = new Set(shown.map((t) => t.name));
  const nodeW = 200;
  const nodeH = 74;
  const gapX = 48;
  const gapY = 48;
  const padX = 28;
  const padY = 24;
  const cols = Math.min(Math.max(shown.length, 1), 3);
  const rows = Math.ceil(shown.length / cols);

  const positioned: PositionedNode<DetailedDbTableSchema>[] = [];
  const byName = new Map<string, PositionedNode<DetailedDbTableSchema>>();

  shown.forEach((tbl, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const pn: PositionedNode<DetailedDbTableSchema> = {
      item: tbl,
      x: padX + col * (nodeW + gapX),
      y: padY + row * (nodeH + gapY),
      width: nodeW,
      height: nodeH,
    };
    positioned.push(pn);
    byName.set(tbl.name, pn);
  });

  const edges: PositionedEdge[] = [];
  relationships.forEach((rel, idx) => {
    if (!shownSet.has(rel.sourceTable) || !shownSet.has(rel.targetTable)) return;
    const src = byName.get(rel.sourceTable);
    const tgt = byName.get(rel.targetTable);
    if (!src || !tgt) return;
    edges.push({
      id: `${rel.constraintName}-${idx}`,
      sourceId: rel.sourceTable,
      targetId: rel.targetTable,
      label: `${rel.sourceColumn} -> ${rel.targetColumn}`,
      x1: src.x + src.width / 2,
      y1: src.y + src.height / 2,
      x2: tgt.x + tgt.width / 2,
      y2: tgt.y + tgt.height / 2,
    });
  });

  return {
    width: Math.max(680, cols * nodeW + Math.max(0, cols - 1) * gapX + padX * 2),
    height: Math.max(220, rows * nodeH + Math.max(0, rows - 1) * gapY + padY * 2),
    nodes: positioned,
    edges,
    truncatedCount: Math.max(0, tables.length - shown.length),
  };
}

/** Which site this is, from its address. The build type is "production" on every deployed site, the dev one included. */
export function environmentOf(hostname: string): string {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return 'LOCAL';
  const known: Record<string, string> = { dev: 'DEVELOPMENT', qa: 'QA', test: 'TEST', staging: 'STAGING', uat: 'UAT' };
  return hostname.split('.').map((part) => known[part]).find(Boolean) ?? 'PRODUCTION';
}
