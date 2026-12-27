import { useCallback, useEffect, useState } from 'react';
import { createAnalyticsHubApi, type AnalyticsModuleInfo, type AnalyticsReport } from '@manacommunityapp/api-sdk';
import {
  AnalyticsHubIndexView,
  AnalyticsReportPageView,
  Button,
  isoLocalDate,
  lastAnalyticsDays,
} from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import ReportsCentrePage from './ReportsCentrePage';

const analyticsApi = createAnalyticsHubApi(api);
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

const PLATFORM_ROUTE_MAP: Record<string, string> = {
  '/platform/revenue': '/subscriptions',
  '/platform/ops': '/architecture',
  '/admin': '/communities',
};

function parseAnalyticsLocation(pathname: string, search: string): {
  moduleKey?: string;
  pageKey?: string;
  from: string;
  to: string;
} {
  const parts = pathname.replace(/\/+$/, '').split('/').filter(Boolean);
  const params = new URLSearchParams(search);
  const defaults = lastAnalyticsDays(30);
  const rawFrom = params.get('from') ?? '';
  const rawTo = params.get('to') ?? '';
  return {
    moduleKey: parts[0] === 'analytics' && parts[1] ? decodeURIComponent(parts[1]) : undefined,
    pageKey: parts[0] === 'analytics' && parts[2] ? decodeURIComponent(parts[2]) : undefined,
    from: ISO_DATE.test(rawFrom) ? rawFrom : defaults.from,
    to: ISO_DATE.test(rawTo) ? rawTo : defaults.to,
  };
}

function buildAnalyticsUrl(path: string, from: string, to: string): string {
  const params = new URLSearchParams({ from, to });
  return `${path}?${params.toString()}`;
}

export function resolveSuperAdminAnalyticsLink(href: string | null): string | null {
  return href ? (PLATFORM_ROUTE_MAP[href] ?? null) : null;
}

export default function PlatformAnalyticsPage({
  pathname,
  onNavigate,
}: {
  pathname: string;
  onNavigate(href: string): void;
}) {
  const [search, setSearch] = useState(() => window.location.search);
  const { moduleKey, pageKey, from, to } = parseAnalyticsLocation(pathname, search);

  const [modules, setModules] = useState<AnalyticsModuleInfo[] | null>(null);
  const [modulesLoading, setModulesLoading] = useState(true);
  const [modulesError, setModulesError] = useState('');

  const [report, setReport] = useState<AnalyticsReport | null>(null);
  const [reportLoading, setReportLoading] = useState(false);
  const [reportError, setReportError] = useState('');

  useEffect(() => {
    const onPop = () => setSearch(window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const pushAnalytics = (path: string, nextFrom = from, nextTo = to, replace = false) => {
    const url = buildAnalyticsUrl(path, nextFrom, nextTo);
    if (replace) window.history.replaceState(null, '', url);
    else window.history.pushState(null, '', url);
    setSearch(`?from=${encodeURIComponent(nextFrom)}&to=${encodeURIComponent(nextTo)}`);
    onNavigate(path);
  };

  const loadModules = useCallback(async () => {
    setModulesLoading(true);
    setModulesError('');
    try {
      const list = await analyticsApi.getModules();
      const platform = list.filter((item) => item.scope === 'PLATFORM');
      setModules(platform.length > 0 ? platform : list);
    } catch (cause) {
      setModulesError(cause instanceof Error ? cause.message : 'Platform analytics could not be loaded.');
    } finally {
      setModulesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadModules();
  }, [loadModules]);

  const activeModule = moduleKey ? modules?.find((candidate) => candidate.key === moduleKey) : undefined;
  const activePage = pageKey ? activeModule?.pages.find((candidate) => candidate.key === pageKey) : undefined;

  useEffect(() => {
    if (activeModule && !activePage && activeModule.pages.length > 0) {
      pushAnalytics(`/analytics/${encodeURIComponent(activeModule.key)}/${encodeURIComponent(activeModule.pages[0].key)}`, from, to, true);
    }
  }, [activeModule, activePage]);

  const loadReport = useCallback(async () => {
    if (!activeModule || !activePage || from > to) return;
    setReportLoading(true);
    setReportError('');
    try {
      setReport(await analyticsApi.getReport(activeModule.key, activePage.key, { from, to }));
    } catch (cause) {
      setReportError(cause instanceof Error ? cause.message : 'These figures could not be loaded.');
    } finally {
      setReportLoading(false);
    }
  }, [activeModule, activePage, from, to]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  if (moduleKey === 'reports') {
    return <ReportsCentrePage onBack={() => pushAnalytics('/analytics')} />;
  }

  if (!moduleKey) {
    return (
      <div className="space-y-3">
        <div className="flex justify-end">
          <Button size="sm" variant="outline" onClick={() => onNavigate('/analytics/reports')}>Open Reports Centre</Button>
        </div>
        <AnalyticsHubIndexView
          title="Platform analytics"
          description="Cross-community footprint, SaaS plans, module revenue, platform reliability and privacy SLAs"
          modules={modules}
          loading={modulesLoading}
          error={modulesError}
          emptyMessage="No platform analytics modules are available."
          onRetry={() => void loadModules()}
          onOpenModule={(key) => pushAnalytics(`/analytics/${encodeURIComponent(key)}`)}
        />
      </div>
    );
  }

  if (modulesLoading) {
    return (
      <AnalyticsHubIndexView
        title="Platform analytics"
        modules={null}
        loading
        onOpenModule={(key) => pushAnalytics(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (modulesError) {
    return (
      <AnalyticsHubIndexView
        title="Platform analytics"
        modules={null}
        error={modulesError}
        onRetry={() => void loadModules()}
        onOpenModule={(key) => pushAnalytics(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  if (!activeModule || !activePage) {
    return (
      <AnalyticsHubIndexView
        title="Platform analytics"
        modules={[]}
        emptyMessage="This platform analytics view is not available."
        onOpenModule={(key) => pushAnalytics(`/analytics/${encodeURIComponent(key)}`)}
      />
    );
  }

  return (
    <AnalyticsReportPageView
      module={activeModule}
      page={activePage}
      from={from}
      to={to}
      maxDate={isoLocalDate(new Date())}
      report={report}
      loading={reportLoading && !report}
      fetching={reportLoading}
      error={reportError}
      onBack={() => pushAnalytics('/analytics')}
      onSelectPage={(nextPage) =>
        pushAnalytics(`/analytics/${encodeURIComponent(activeModule.key)}/${encodeURIComponent(nextPage)}`)
      }
      onChangePeriod={(period) => pushAnalytics(pathname, period.from, period.to, true)}
      onRefresh={() => void loadReport()}
      resolveLink={resolveSuperAdminAnalyticsLink}
      onNavigateLink={(href) => onNavigate(href)}
    />
  );
}
