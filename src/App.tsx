import { lazy, Suspense, useEffect, useRef, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, createNodApi, listPortalNodModules, ManaApiError, NOD_PORTAL_PROFILES, resolveNodModuleContext, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, AuthPanel, Badge, Button, Card, CardContent, Input, NodModuleDrawerButton, PageHeader, Spinner, UserProfileMenu } from '@manacommunityapp/ui-kit';

const nodApi = createNodApi({ portal: 'super-admin' });
const nodProfile = NOD_PORTAL_PROFILES['super-admin'];
const nodModules = [...listPortalNodModules('super-admin')];
import { api, onUnauthorized } from './lib/api';
import OverviewPage from './OverviewPage';
import './index.css';

const CommunitiesPage = lazy(() => import('./CommunitiesPage'));
const OrganizationsPage = lazy(() => import('./OrganizationsPage'));
const UsersPage = lazy(() => import('./UsersPage'));
const PermissionsPage = lazy(() => import('./PermissionsPage'));
const RoleTemplatesPage = lazy(() => import('./RoleTemplatesPage'));
const SubscriptionsPage = lazy(() => import('./SubscriptionsPage'));
const AuditLogsPage = lazy(() => import('./AuditLogsPage'));
const PlatformSettingsPage = lazy(() => import('./PlatformSettingsPage'));
const PlatformResiliencePage = lazy(() => import('./PlatformResiliencePage'));
const PlatformAnalyticsPage = lazy(() => import('./PlatformAnalyticsPage'));
const WorkforcePage = lazy(() => import('./WorkforcePage'));
const CpnNetworkPage = lazy(() => import('./CpnNetworkPage'));
const FreshPlatformPage = lazy(() => import('./FreshPlatformPage'));
const PlatformCommsProvisionPage = lazy(() => import('./PlatformCommsProvisionPage'));
const EducationSuperAdminPage = lazy(() => import('./EducationSuperAdminPage'));
const QualityControlPage = lazy(() => import('./QualityControlPage'));
const PlatformControlCenterPage = lazy(() => import('./control-center/PlatformControlCenterPage'));
const DirectoryManagementPage = lazy(() => import('./DirectoryManagementPage'));
const EmailToolsPage = lazy(() => import('./EmailToolsPage'));
const PilotKpisPage = lazy(() => import('./PilotKpisPage'));
const PaymentSettingsAnalyticsPage = lazy(() => import('./PaymentSettingsAnalyticsPage'));
const VerticalAdminPage = lazy(() => import('./VerticalAdminPage'));
const ClientMigrationPage = lazy(() => import('./ClientMigrationPage'));

const portalName = 'Mana Platform Admin';
const auth = createAuthApi(api);
const superAdminRule = getPortalAccessRule('super-admin');
const navGroups = [
  { id: 'command', title: 'Command Center', items: [
    { id: 'overview', label: 'Overview', href: '/' },
    { id: 'analytics', label: 'Analytics Hub', href: '/analytics' },
    { id: 'architecture', label: 'Platform Control Center', href: '/architecture' },
  ] },
  { id: 'control', title: 'Architecture & Ops', items: [
    { id: 'arch-map', label: 'Architecture Map', href: '/architecture/map' },
    { id: 'arch-modules', label: 'Modules & Services', href: '/architecture/modules' },
    { id: 'arch-tenants', label: 'Tenant Health', href: '/architecture/tenants' },
    { id: 'arch-database', label: 'Database & ER', href: '/architecture/database' },
    { id: 'arch-apis', label: 'API Catalog', href: '/architecture/apis' },
    { id: 'arch-logs', label: 'Logs & Traces', href: '/architecture/logs' },
    { id: 'arch-ops', label: 'Queues, Jobs & Ops', href: '/architecture/operations' },
    { id: 'arch-integrations', label: 'Integrations & Webhooks', href: '/architecture/integrations' },
    { id: 'arch-config', label: 'Feature Flags', href: '/architecture/configuration' },
    { id: 'arch-governance', label: 'Governance & Changes', href: '/architecture/governance' },
    { id: 'arch-payments', label: 'Payment Ops', href: '/architecture/payments' },
    { id: 'arch-recovery', label: 'Apps & Recovery', href: '/architecture/recovery' },
    { id: 'platform-ops', label: 'FinOps & Recovery', href: '/platform-ops' },
  ] },
  { id: 'platform', title: 'Governance & Admin', items: [
    { id: 'communities', label: 'Communities', href: '/communities' },
    { id: 'organisations', label: 'Organisations', href: '/organisations' },
    { id: 'users', label: 'Users', href: '/users' },
    { id: 'directory', label: 'Directory & Committees', href: '/directory' },
    { id: 'role-templates', label: 'Role templates', href: '/role-templates' },
    { id: 'permissions', label: 'Menu permissions', href: '/permissions' },
    { id: 'subscriptions', label: 'Subscriptions', href: '/subscriptions' },
    { id: 'payment-settings', label: 'Payment Settings & Analytics', href: '/payment-settings' },
    { id: 'pilot-kpis', label: 'Pilot KPIs', href: '/pilot-kpis' },
    { id: 'client-migration', label: 'Client Migration', href: '/client-migration' },
    { id: 'email-tools', label: 'Email Builder & Logs', href: '/email-tools' },
    { id: 'audit-logs', label: 'Audit logs', href: '/audit-logs' },
    { id: 'comms-provision', label: 'Provisioning, Comms & DPDP', href: '/comms-provision' },
    { id: 'settings', label: 'Platform Settings', href: '/settings' },
  ] },
  { id: 'verticals', title: 'Verticals & Quality', items: [
    { id: 'qa-control', label: 'Quality Control', href: '/qa-control' },
    { id: 'verticals-admin', label: 'Sports Meta & Jewellery', href: '/verticals-admin' },
    { id: 'cpn', label: 'CPN Network', href: '/cpn' },
    { id: 'fresh-platform', label: 'Mana Fresh Hub', href: '/fresh-platform' },
    { id: 'workforce', label: 'Workforce & HRM', href: '/workforce' },
    { id: 'education', label: 'Education ERP', href: '/education' },
  ] },
];

const routeIds: Record<string, string> = {
  '/': 'overview',
  '/analytics': 'analytics',
  '/architecture': 'architecture',
  '/architecture/map': 'arch-map',
  '/architecture/modules': 'arch-modules',
  '/architecture/tenants': 'arch-tenants',
  '/architecture/database': 'arch-database',
  '/architecture/apis': 'arch-apis',
  '/architecture/logs': 'arch-logs',
  '/architecture/operations': 'arch-ops',
  '/architecture/integrations': 'arch-integrations',
  '/architecture/configuration': 'arch-config',
  '/architecture/governance': 'arch-governance',
  '/architecture/payments': 'arch-payments',
  '/architecture/recovery': 'arch-recovery',
  '/admin/operations': 'arch-ops',
  '/platform/ops': 'architecture',
  '/communities': 'communities',
  '/organisations': 'organisations',
  '/cpn': 'cpn',
  '/fresh-platform': 'fresh-platform',
  '/workforce': 'workforce',
  '/education': 'education',
  '/users': 'users',
  '/role-templates': 'role-templates',
  '/permissions': 'permissions',
  '/subscriptions': 'subscriptions',
  '/audit-logs': 'audit-logs',
  '/qa-control': 'qa-control',
  '/platform-ops': 'platform-ops',
  '/comms-provision': 'comms-provision',
  '/settings': 'settings',
  '/directory': 'directory',
  '/email-tools': 'email-tools',
  '/pilot-kpis': 'pilot-kpis',
  '/payment-settings': 'payment-settings',
  '/verticals-admin': 'verticals-admin',
  '/client-migration': 'client-migration',
};
function normalizedPath(pathname: string): string { return pathname.replace(/\/+$/, '') || '/'; }
function routeId(pathname: string): string | null {
  const path = normalizedPath(pathname);
  if (path === '/analytics' || path.startsWith('/analytics/')) return 'analytics';
  if (path === '/architecture/showcase') return 'architecture';
  if (path === '/admin/operations') return 'arch-ops';
  if (path === '/platform/ops') return 'architecture';
  return routeIds[path] ?? null;
}
function isArchitectureRoute(id: string): boolean {
  return id === 'architecture' || id.startsWith('arch-');
}
type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function PlatformWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [pathname, setPathname] = useState(() => normalizedPath(window.location.pathname));
  const [activeItemId, setActiveItemId] = useState(() => routeId(window.location.pathname) ?? 'overview');
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState('');
  const [theme, setTheme] = useState<'light' | 'dark'>(() => (localStorage.getItem('mana-sa-theme') === 'dark' ? 'dark' : 'light'));
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
    localStorage.setItem('mana-sa-theme', theme);
  }, [theme]);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((prev) => !prev);
      } else if (event.key === 'Escape') {
        setPaletteOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);
  const allNavItems = navGroups.flatMap((group) => group.items.map((item) => ({ ...item, group: group.title })));
  const paletteMatches = allNavItems.filter((item) => {
    const q = paletteQuery.trim().toLowerCase();
    return !q || item.label.toLowerCase().includes(q) || item.href.toLowerCase().includes(q) || item.group.toLowerCase().includes(q);
  });
  useEffect(() => {
    const syncRoute = () => {
      const nextPath = normalizedPath(window.location.pathname);
      const current = routeId(nextPath);
      if (current === null) window.history.replaceState(null, '', '/');
      setPathname(current === null ? '/' : nextPath);
      setActiveItemId(current ?? 'overview');
    };
    window.addEventListener('popstate', syncRoute);
    syncRoute();
    return () => window.removeEventListener('popstate', syncRoute);
  }, []);
  function navigate(item: { id?: string; href?: string }) {
    if (!item.href) return;
    const nextPath = normalizedPath(item.href);
    const nextId = routeId(nextPath);
    if (nextId === null) return;
    if (normalizedPath(window.location.pathname) !== nextPath && !nextPath.startsWith('/analytics/')) {
      window.history.pushState(null, '', nextPath);
    }
    setPathname(nextPath);
    setActiveItemId(item.id ?? nextId);
  }
  return (
    <PortalAccessProvider
      portal="super-admin"
      subject={user}
      rule={superAdminRule}
      fallback={<main className="grid min-h-screen place-items-center"><Spinner label="Verifying platform administrator access" /></main>}
      denied={(decision) => <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Platform workspace unavailable" description={decision.message} /><Button variant="outline" onClick={onLogout} disabled={busy}>Sign out</Button></CardContent></Card></main>}
    >
      <AppShell
        brand={
          <span className="inline-flex items-center gap-2.5">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-[#4F46E5] text-sm font-bold text-white shadow-sm">
              M
            </span>
            <span className="font-bold tracking-tight text-white">Mana</span>
          </span>
        }
        portalName={portalName}
        sidebarVariant="brand"
        activeItemId={activeItemId}
        navGroups={navGroups}
        onNavigate={navigate}
        footer={
          <div className="flex items-center justify-between gap-2 text-xs text-indigo-100/80">
            <span className="truncate font-mono" title={pathname}>route: {pathname}</span>
            <span className="shrink-0 rounded-full bg-[#2A358C] px-2 py-0.5 font-semibold text-white">v4.18</span>
          </div>
        }
        headerActions={
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              title="Open command palette (Ctrl+K)"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--mana-bg-elevated)] px-2.5 text-xs font-medium text-[var(--muted-foreground)] transition-colors hover:border-[var(--primary)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] sm:px-3"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span className="hidden sm:inline">Jump to route…</span>
              <kbd className="hidden rounded border border-[var(--border)] bg-[var(--card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[var(--foreground)] sm:inline">
                Ctrl+K
              </kbd>
            </button>
            <Badge variant="primary" className="hidden sm:inline-flex">Super Admin</Badge>
            <button
              type="button"
              onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              title={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid h-9 w-9 place-items-center rounded-lg border border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] transition-colors hover:bg-[var(--muted)] hover:text-[var(--foreground)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
            >
              {theme === 'dark' ? (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              ) : (
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              )}
            </button>
          </div>
        }
        userMenu={
          <UserProfileMenu
            name={user.fullName || user.email || String(user.userId)}
            email={user.email}
            roleLabel="Super Admin"
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            onLogout={onLogout}
            busy={busy}
          />
        }
      >
        {paletteOpen ? (
          <div role="dialog" aria-modal="true" aria-label="Quick navigation" className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B1026]/60 p-4 pt-20 backdrop-blur-xs" onClick={() => setPaletteOpen(false)}>
            <div className="w-full max-w-xl space-y-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-2xl" onClick={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-2 border-b border-[var(--border)] pb-3">
                <Input
                  autoFocus
                  placeholder="Jump to any page, route, or module..."
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                />
                <kbd className="shrink-0 rounded-md border border-[var(--border)] bg-[var(--muted)] px-2 py-1 font-mono text-[11px] font-semibold text-[var(--muted-foreground)]">
                  ESC
                </kbd>
              </div>
              <ul className="max-h-80 divide-y divide-[var(--border)] overflow-y-auto">
                {paletteMatches.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-sm transition-colors hover:bg-[var(--mana-accent-soft)]"
                      onClick={() => {
                        navigate(item);
                        setPaletteOpen(false);
                        setPaletteQuery('');
                      }}
                    >
                      <span className="min-w-0">
                        <span className="block truncate font-semibold text-[var(--foreground)]">{item.label}</span>
                        <span className="block text-[11px] text-[var(--muted-foreground)]">{item.group}</span>
                      </span>
                      <span className="shrink-0 font-mono text-xs text-[var(--muted-foreground)]">{item.href}</span>
                    </button>
                  </li>
                ))}
                {paletteMatches.length === 0 ? <li className="px-3 py-6 text-center text-xs text-[var(--muted-foreground)]">No matching pages or routes.</li> : null}
              </ul>
            </div>
          </div>
        ) : null}
        <Suspense fallback={<div className="grid min-h-48 place-items-center"><Spinner label="Loading workspace module" /></div>}>
        {isArchitectureRoute(activeItemId) ? <PlatformControlCenterPage pathname={pathname === '/admin/operations' ? '/architecture/operations' : pathname === '/platform/ops' || pathname === '/architecture/showcase' ? '/architecture' : pathname} onNavigate={(href) => navigate({ href })} /> : activeItemId === 'analytics' ? <PlatformAnalyticsPage pathname={pathname} onNavigate={(href) => navigate({ href })} /> : activeItemId === 'communities' ? <CommunitiesPage /> : activeItemId === 'organisations' ? <OrganizationsPage /> : activeItemId === 'directory' ? <DirectoryManagementPage /> : activeItemId === 'email-tools' ? <EmailToolsPage communityId={user.communityId} /> : activeItemId === 'pilot-kpis' ? <PilotKpisPage /> : activeItemId === 'payment-settings' ? <PaymentSettingsAnalyticsPage /> : activeItemId === 'verticals-admin' ? <VerticalAdminPage /> : activeItemId === 'client-migration' ? <ClientMigrationPage /> : activeItemId === 'cpn' ? <CpnNetworkPage /> : activeItemId === 'fresh-platform' ? <FreshPlatformPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : activeItemId === 'education' ? <EducationSuperAdminPage /> : activeItemId === 'users' ? <UsersPage /> : activeItemId === 'role-templates' ? <RoleTemplatesPage /> : activeItemId === 'permissions' ? <PermissionsPage /> : activeItemId === 'subscriptions' ? <SubscriptionsPage /> : activeItemId === 'audit-logs' ? <AuditLogsPage /> : activeItemId === 'qa-control' ? <QualityControlPage /> : activeItemId === 'platform-ops' ? <PlatformResiliencePage /> : activeItemId === 'comms-provision' ? <PlatformCommsProvisionPage /> : activeItemId === 'settings' ? <PlatformSettingsPage /> : <OverviewPage onNavigate={(href) => navigate({ href })} />}
        </Suspense>
      </AppShell>
      <NodModuleDrawerButton
        variant="floating"
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        activeModule={resolveNodModuleContext('super-admin', pathname)}
        modules={nodModules}
        reviewerName={user.fullName || user.email}
        guardrails={nodProfile.guardrails}
      />
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [sessionNotice, setSessionNotice] = useState('');
  const sessionStatusRef = useRef<Session['status']>('loading');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    sessionStatusRef.current = session.status;
  }, [session.status]);

  useEffect(() => {
    return onUnauthorized(() => {
      if (sessionStatusRef.current !== 'ready') return;
      sessionStatusRef.current = 'signed-out';
      setSessionNotice('Your session expired. Please sign in again.');
      setSession({ status: 'signed-out' });
    });
  }, []);

  useEffect(() => {
    let active = true;
    auth.getMe().then((user) => { if (active) setSession({ status: 'ready', user }); })
      .catch((cause: unknown) => {
        if (!active) return;
        if (cause instanceof ManaApiError && cause.status === 401) setSession({ status: 'signed-out' });
        else setSession({ status: 'error', message: errorMessage(cause) });
      });
    return () => { active = false; };
  }, []);

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await auth.login({ identifier: identifier.trim(), password });
      setPassword('');
      setSession({ status: 'ready', user: await auth.getMe() });
    } catch (cause) { setError(errorMessage(cause)); }
    finally { setBusy(false); }
  }

  async function handleLogout() {
    setBusy(true);
    try { await auth.logout(); } catch { /* the server session may already have expired */ }
    setSessionNotice('');
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return (
    <AuthPanel
      description="Use your Mana account to open the platform administrator workspace."
      auth={auth}
      allowSignUp={false}
      notice={sessionNotice || undefined}
      onAuthenticated={async () => {
        setSessionNotice('');
        setSession({ status: 'ready', user: await auth.getMe() });
      }}
    />
  );
  return <PlatformWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
