export interface QaLatestRun {
  status: string;
  conclusion: string;
  branch: string | null;
  workflowName?: string | null;
  updatedAt: string | null;
  url: string;
}

export interface QaRepositoryEntry {
  repo: string;
  area: string;
  kind: string;
  latestRun: QaLatestRun;
}

export interface QaSentryIssueSummary {
  id: string;
  shortId: string;
  title: string;
  level: string;
  count: number;
  userCount?: number;
  project?: string;
  lastSeen?: string | null;
  permalink?: string | null;
  isUnhandled?: boolean;
}

export interface QaSentryMonitoring {
  configured: boolean;
  status: string;
  gatePassed: boolean;
  environment?: string;
  checkedAt?: string;
  metrics: {
    unresolvedFatalCount: number;
    unresolvedErrorCount: number;
    totalErrorEvents24h: number;
    crashFreeSessionRate: number | null;
  };
  topIssues?: QaSentryIssueSummary[];
  reasons?: string[];
}

export interface QaControlReport {
  generatedAt: string;
  org: string;
  mode: string;
  releaseReadiness?: {
    passed: boolean;
    requireSentry?: boolean;
    ciFailingCount?: number;
    sentryGatePassed?: boolean;
    blockers?: string[];
  };
  monitoring?: {
    sentry?: QaSentryMonitoring;
  };
  ciSummary: {
    total: number;
    passing: number;
    failing: number;
    inProgress: number;
    unknown: number;
  };
  traceability: {
    totalModules: number;
    totalSpecFiles: number;
    totalTestCases: number;
    byPriority: Record<string, number>;
    summaryByModule: Record<string, number>;
  };
  repositories: QaRepositoryEntry[];
}

export type QaFilter = 'all' | 'passing' | 'failing' | 'unknown';

export function safeQaUrl(raw: string): string | null {
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'https:') return parsed.toString();
    if (parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')) {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function qaStatusCategory(conclusion?: string | null): Exclude<QaFilter, 'all'> {
  const c = String(conclusion ?? '').toLowerCase();
  if (c === 'success') return 'passing';
  if (c === 'failure' || c === 'timed_out' || c === 'cancelled') return 'failing';
  return 'unknown';
}

export function qaBadgeVariant(conclusion?: string | null): 'success' | 'danger' | 'warning' | 'default' {
  const c = String(conclusion ?? '').toLowerCase();
  if (c === 'success' || c === 'pass') return 'success';
  if (c === 'failure' || c === 'timed_out' || c === 'cancelled' || c === 'fail') return 'danger';
  if (c === 'in_progress' || c === 'queued' || c === 'unreachable') return 'warning';
  return 'default';
}

export function filterQaRepositories(repos: readonly QaRepositoryEntry[], filter: QaFilter): QaRepositoryEntry[] {
  if (filter === 'all') return [...repos];
  return repos.filter((entry) => qaStatusCategory(entry.latestRun?.conclusion) === filter);
}

export function parseQaControlReport(input: unknown): QaControlReport | null {
  if (!input || typeof input !== 'object') return null;
  const obj = input as Record<string, unknown>;
  if (
    typeof obj.generatedAt !== 'string' ||
    typeof obj.org !== 'string' ||
    !obj.ciSummary ||
    typeof obj.ciSummary !== 'object' ||
    !obj.traceability ||
    typeof obj.traceability !== 'object' ||
    !Array.isArray(obj.repositories)
  ) {
    return null;
  }

  const ci = obj.ciSummary as Record<string, unknown>;
  const tr = obj.traceability as Record<string, unknown>;
  if (
    typeof ci.total !== 'number' ||
    typeof tr.totalModules !== 'number' ||
    typeof tr.totalTestCases !== 'number' ||
    !tr.byPriority ||
    typeof tr.byPriority !== 'object' ||
    !tr.summaryByModule ||
    typeof tr.summaryByModule !== 'object'
  ) {
    return null;
  }

  return input as QaControlReport;
}
