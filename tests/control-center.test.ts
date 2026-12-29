import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildTopologyNodes,
  computeErGraphLayout,
  computeTopologyLayout,
  environmentOf,
  filterApiCatalog,
  filterDetailedSchema,
  formatLatency,
  generateManaBuddyDiagnostics,
  healthBadgeVariant,
  summarizeServices,
} from '../src/control-center/controlCenterModel.ts';
import type { DetailedDbSchemaResponse, PlatformOpsOverviewDto, ServiceHealthDto } from '../src/control-center/types.ts';

const sampleServices: ServiceHealthDto[] = [
  { id: 'core-service', name: 'Core API', category: 'CORE', status: 'UP', port: 8080, endpoint: '/actuator/health', latencyMs: 12, version: '1.0', gitCommit: 'abc', errorRatePercent: 0, uptimeSeconds: 120, details: 'ok', lastChecked: '2026-12-27T00:00:00Z' },
  { id: 'redis-cache', name: 'Redis', category: 'INFRASTRUCTURE', status: 'UNKNOWN', port: 6379, endpoint: 'unprobed', latencyMs: -1, version: 'unknown', gitCommit: 'unknown', errorRatePercent: 0, uptimeSeconds: 0, details: 'no probe', lastChecked: '2026-12-27T00:00:00Z' },
  { id: 'finance-service', name: 'Finance', category: 'DOMAIN', status: 'DOWN', port: 8083, endpoint: '/actuator/health', latencyMs: 1200, version: 'unknown', gitCommit: 'unknown', errorRatePercent: 100, uptimeSeconds: 0, details: 'timeout', lastChecked: '2026-12-27T00:00:00Z' },
];

test('formatLatency never reports negative sentinel values as healthy latency', () => {
  assert.equal(formatLatency(-1), 'Unavailable');
  assert.equal(formatLatency(null), 'Unavailable');
  assert.equal(formatLatency(42), '42 ms');
});

test('summarizeServices and healthBadgeVariant classify UNKNOWN honestly', () => {
  assert.deepEqual(summarizeServices(sampleServices), { total: 3, up: 1, degraded: 0, down: 1, unknown: 1 });
  assert.equal(healthBadgeVariant('UP'), 'success');
  assert.equal(healthBadgeVariant('DEGRADED'), 'warning');
  assert.equal(healthBadgeVariant('DOWN'), 'danger');
  assert.equal(healthBadgeVariant('UNKNOWN'), 'default');
});

test('generateManaBuddyDiagnostics never claims healthy when telemetry is missing', () => {
  const missing = generateManaBuddyDiagnostics(null, null);
  assert.ok(missing[0].title.includes('coverage incomplete'));
  assert.ok(missing[0].unavailableSignals.length >= 2);

  const overview: PlatformOpsOverviewDto = {
    generatedAt: '2026-12-27T00:00:00Z',
    overallStatus: 'DEGRADED',
    uptimeSeconds: 120,
    activeWebsockets: -1,
    failedRequestsTotal: 5,
    clusterMetrics: {
      cpuLoadPercent: 20, totalMemoryMb: 1000, usedMemoryMb: 500, memoryPercent: 50,
      totalDiskGb: 100, usedDiskGb: 50, diskPercent: 50, jvmUsedMemoryMb: 200, jvmMaxMemoryMb: 512,
      jvmPercent: 39, activeThreads: 40, uptimeSeconds: 120, totalRequestsTracked: 50,
      totalFailedRequests: 5, overallErrorRate: 10, p95LatencyMs: 320, latencySampleCount: 50,
    },
    services: sampleServices,
    recentFailures: [],
    queueLags: [],
    migrations: [],
    activeIncidents: [],
    telemetryNotes: ['Redis exporter unavailable.'],
  };
  const cards = generateManaBuddyDiagnostics(overview, null);
  assert.ok(cards.some((c) => c.id === 'svc-down' && c.severity === 'CRITICAL'));
  assert.ok(cards.some((c) => c.id === 'error-rate' && c.severity === 'CRITICAL'));
  assert.ok(cards.some((c) => c.id === 'coverage-gaps' && c.unavailableSignals.length > 0));
});

test('filterApiCatalog filters by method and keyword', () => {
  const groups = [
    { tag: 'Sports', endpoints: [{ method: 'GET', path: '/api/sports/matches', handler: 'listMatches' }, { method: 'POST', path: '/api/sports/scores', handler: 'submitScore' }] },
    { tag: 'Finance', endpoints: [{ method: 'GET', path: '/api/finance/ledger', handler: 'getLedger' }] },
  ];
  const filtered = filterApiCatalog(groups, 'sports', 'POST');
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].endpoints[0].path, '/api/sports/scores');
});

test('filterDetailedSchema filters tables by module and preserves matching FK edges', () => {
  const schema: DetailedDbSchemaResponse = {
    schemaName: 'manacommunity',
    capturedAt: '2026-12-27T00:00:00Z',
    tableCount: 2,
    relationshipCount: 1,
    tables: [
      { name: 'sports_match', module: 'Sports', estimatedRowCount: 50, totalSizeBytes: 8192, columns: [{ name: 'id', dataType: 'bigint', nullable: false, defaultValue: null, primaryKey: true, unique: true, foreignKeyTarget: null }], indexes: [] },
      { name: 'event_booking', module: 'Events', estimatedRowCount: 20, totalSizeBytes: 4096, columns: [{ name: 'id', dataType: 'bigint', nullable: false, defaultValue: null, primaryKey: true, unique: true, foreignKeyTarget: null }], indexes: [] },
    ],
    relationships: [
      { constraintName: 'fk_match_event', sourceTable: 'sports_match', sourceColumn: 'event_id', targetTable: 'event_booking', targetColumn: 'id' },
    ],
    warnings: [],
  };
  const res = filterDetailedSchema(schema, 'Sports', 'match');
  assert.equal(res.tables.length, 1);
  assert.equal(res.tables[0].name, 'sports_match');
  assert.equal(res.relationships.length, 1);
});

test('buildTopologyNodes combines probed services and unprobed gateway inventory', () => {
  const nodes = buildTopologyNodes(sampleServices, { 'core-service': ['redis-cache'] }, {
    'payments-service': { owningService: 'Payments', devPort: 8087, apiVersion: 'v1', dependencies: ['core-service'] },
  });
  assert.ok(nodes.some((n) => n.id === 'clients-web-mobile' && n.layer === 'edge'));
  assert.ok(nodes.some((n) => n.id === 'core-service' && n.status === 'UP' && n.dependencies.includes('redis-cache')));
  assert.ok(nodes.some((n) => n.id === 'payments-service' && n.status === 'UNKNOWN' && n.source === 'gateway'));
});

test('computeTopologyLayout and computeErGraphLayout generate valid coordinates and edges', () => {
  const topoNodes = buildTopologyNodes(sampleServices, { 'core-service': ['redis-cache'] }, null);
  const topo = computeTopologyLayout(topoNodes);
  assert.ok(topo.width >= 780 && topo.height >= 260);
  assert.equal(topo.nodes.length, topoNodes.length);
  assert.ok(topo.edges.some((e) => e.sourceId === 'core-service' && e.targetId === 'redis-cache'));

  const tables = [
    { name: 'sports_match', module: 'Sports', estimatedRowCount: 50, totalSizeBytes: 8192, columns: [{ name: 'id', dataType: 'bigint', nullable: false, defaultValue: null, primaryKey: true, unique: true, foreignKeyTarget: null }], indexes: [] },
    { name: 'event_booking', module: 'Events', estimatedRowCount: 20, totalSizeBytes: 4096, columns: [{ name: 'id', dataType: 'bigint', nullable: false, defaultValue: null, primaryKey: true, unique: true, foreignKeyTarget: null }], indexes: [] },
  ];
  const rels = [{ constraintName: 'fk_match_event', sourceTable: 'sports_match', sourceColumn: 'event_id', targetTable: 'event_booking', targetColumn: 'id' }];
  const er = computeErGraphLayout(tables, rels, 1);
  assert.equal(er.nodes.length, 1);
  assert.equal(er.truncatedCount, 1);
  assert.equal(er.edges.length, 0);

  const erFull = computeErGraphLayout(tables, rels, 10);
  assert.equal(erFull.edges.length, 1);
  assert.equal(erFull.truncatedCount, 0);
});

test('environmentOf reads the site from its address', () => {
  assert.equal(environmentOf('platform.dev.manacommunityhub.com'), 'DEVELOPMENT');
  assert.equal(environmentOf('platform.manacommunityhub.com'), 'PRODUCTION');
  assert.equal(environmentOf('devices.manacommunityhub.com'), 'PRODUCTION');
  assert.equal(environmentOf('localhost'), 'LOCAL');
});
