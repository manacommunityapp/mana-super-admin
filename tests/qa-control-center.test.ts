import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  filterQaRepositories,
  parseQaControlReport,
  qaBadgeVariant,
  qaStatusCategory,
  safeQaUrl,
  type QaRepositoryEntry,
} from '../src/lib/qaControlCenter.ts';

const sampleRepos: QaRepositoryEntry[] = [
  { repo: 'mana-community-app', area: 'Web', kind: 'web', latestRun: { status: 'completed', conclusion: 'success', branch: 'develop', updatedAt: null, url: 'https://github.com/manacommunityapp/mana-community-app/actions' } },
  { repo: 'mana-community-service', area: 'Backend', kind: 'backend', latestRun: { status: 'completed', conclusion: 'failure', branch: 'develop', updatedAt: null, url: 'https://github.com/manacommunityapp/mana-community-service/actions' } },
  { repo: 'mana-community-apps', area: 'Mobile', kind: 'mobile', latestRun: { status: 'offline', conclusion: 'offline', branch: null, updatedAt: null, url: 'https://github.com/manacommunityapp/mana-community-apps/actions' } },
];

describe('safeQaUrl', () => {
  it('allows HTTPS and localhost HTTP only', () => {
    assert.equal(safeQaUrl('https://github.com/org/repo/actions'), 'https://github.com/org/repo/actions');
    assert.equal(safeQaUrl('http://localhost:8080/qa.json'), 'http://localhost:8080/qa.json');
    assert.equal(safeQaUrl('http://evil.example/qa.json'), null);
    assert.equal(safeQaUrl('javascript:alert(1)'), null);
    assert.equal(safeQaUrl('not a url'), null);
  });
});

describe('QA status mapping & filtering', () => {
  it('categorizes conclusions and maps badge variants', () => {
    assert.equal(qaStatusCategory('success'), 'passing');
    assert.equal(qaStatusCategory('timed_out'), 'failing');
    assert.equal(qaStatusCategory('offline'), 'unknown');
    assert.equal(qaBadgeVariant('success'), 'success');
    assert.equal(qaBadgeVariant('failure'), 'danger');
    assert.equal(qaBadgeVariant('in_progress'), 'warning');
    assert.equal(qaBadgeVariant('offline'), 'default');
  });

  it('filters repositories by status category', () => {
    assert.equal(filterQaRepositories(sampleRepos, 'all').length, 3);
    assert.deepEqual(filterQaRepositories(sampleRepos, 'passing').map((r) => r.repo), ['mana-community-app']);
    assert.deepEqual(filterQaRepositories(sampleRepos, 'failing').map((r) => r.repo), ['mana-community-service']);
    assert.deepEqual(filterQaRepositories(sampleRepos, 'unknown').map((r) => r.repo), ['mana-community-apps']);
  });
});

describe('parseQaControlReport', () => {
  it('accepts valid qa-control-center.json shape and rejects invalid payloads', () => {
    const valid = {
      generatedAt: '2026-12-27T00:00:00.000Z',
      org: 'manacommunityapp',
      mode: 'offline',
      ciSummary: { total: 3, passing: 1, failing: 1, inProgress: 0, unknown: 1 },
      traceability: { totalModules: 22, totalSpecFiles: 22, totalTestCases: 88, byPriority: { P0: 31 }, summaryByModule: { contracts: 4 } },
      repositories: sampleRepos,
    };
    assert.equal(parseQaControlReport(valid)?.ciSummary.total, 3);
    assert.equal(
      parseQaControlReport({
        ...valid,
        monitoring: {
          sentry: {
            configured: true,
            status: 'fail',
            gatePassed: false,
            environment: 'production',
            metrics: { unresolvedFatalCount: 1, unresolvedErrorCount: 2, totalErrorEvents24h: 15, crashFreeSessionRate: 0.991 },
            reasons: ['Unresolved fatal issue'],
          },
        },
      })?.monitoring?.sentry?.metrics.unresolvedFatalCount,
      1,
    );
    assert.equal(qaBadgeVariant('pass'), 'success');
    assert.equal(qaBadgeVariant('fail'), 'danger');
    assert.equal(parseQaControlReport(null), null);
    assert.equal(parseQaControlReport({ generatedAt: 'x' }), null);
  });
});
