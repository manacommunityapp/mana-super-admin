import { lazy, Suspense, useEffect, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, UserProfileMenu } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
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
    { id: 'role-templates', label: 'Role templates', href: '/role-templates' },
    { id: 'permissions', label: 'Menu permissions', href: '/permissions' },
    { id: 'subscriptions', label: 'Subscriptions', href: '/subscriptions' },
    { id: 'audit-logs', label: 'Audit logs', href: '/audit-logs' },
    { id: 'comms-provision', label: 'Provisioning, Comms & DPDP', href: '/comms-provision' },
    { id: 'settings', label: 'Platform Settings', href: '/settings' },
  ] },
  { id: 'verticals', title: 'Verticals & Quality', items: [
    { id: 'qa-control', label: 'Quality Control', href: '/qa-control' },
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
        brand={<span className="font-bold tracking-tight text-white">Mana</span>}
        portalName={portalName}
        sidebarVariant="brand"
        activeItemId={activeItemId}
        navGroups={navGroups}
        onNavigate={navigate}
        headerActions={<div className="flex items-center gap-2"><Button variant="outline" size="sm" onClick={() => setPaletteOpen(true)} title="Open command palette (Ctrl+K)">Search <kbd className="ml-1 rounded bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600">Ctrl+K</kbd></Button><Badge variant="success">Super Admin</Badge></div>}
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
          <div role="dialog" aria-modal="true" aria-label="Quick navigation" className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/40 p-4 pt-20" onClick={() => setPaletteOpen(false)}>
            <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-4 shadow-2xl space-y-3" onClick={(e) => e.stopPropagation()}>
              <Input
                autoFocus
                placeholder="Jump to any page or module..."
                value={paletteQuery}
                onChange={(e) => setPaletteQuery(e.target.value)}
              />
              <ul className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {paletteMatches.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm hover:bg-emerald-50"
                      onClick={() => {
                        navigate(item);
                        setPaletteOpen(false);
                        setPaletteQuery('');
                      }}
                    >
                      <span className="font-medium text-slate-900">{item.label}</span>
                      <span className="text-xs text-slate-500">{item.group}</span>
                    </button>
                  </li>
                ))}
                {paletteMatches.length === 0 ? <li className="px-3 py-4 text-center text-xs text-slate-500">No matching pages.</li> : null}
              </ul>
            </div>
          </div>
        ) : null}
        <Suspense fallback={<div className="grid min-h-48 place-items-center"><Spinner label="Loading workspace module" /></div>}>
        {isArchitectureRoute(activeItemId) ? <PlatformControlCenterPage pathname={pathname === '/admin/operations' ? '/architecture/operations' : pathname === '/platform/ops' || pathname === '/architecture/showcase' ? '/architecture' : pathname} onNavigate={(href) => navigate({ href })} /> : activeItemId === 'analytics' ? <PlatformAnalyticsPage pathname={pathname} onNavigate={(href) => navigate({ href })} /> : activeItemId === 'communities' ? <CommunitiesPage /> : activeItemId === 'organisations' ? <OrganizationsPage /> : activeItemId === 'cpn' ? <CpnNetworkPage /> : activeItemId === 'fresh-platform' ? <FreshPlatformPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : activeItemId === 'education' ? <EducationSuperAdminPage /> : activeItemId === 'users' ? <UsersPage /> : activeItemId === 'role-templates' ? <RoleTemplatesPage /> : activeItemId === 'permissions' ? <PermissionsPage /> : activeItemId === 'subscriptions' ? <SubscriptionsPage /> : activeItemId === 'audit-logs' ? <AuditLogsPage /> : activeItemId === 'qa-control' ? <QualityControlPage /> : activeItemId === 'platform-ops' ? <PlatformResiliencePage /> : activeItemId === 'comms-provision' ? <PlatformCommsProvisionPage /> : activeItemId === 'settings' ? <PlatformSettingsPage /> : <OverviewPage />}
        </Suspense>
      </AppShell>
    </PortalAccessProvider>
  );
}

export default function App() {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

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
    setSession({ status: 'signed-out' });
    setBusy(false);
  }

  if (session.status === 'loading') return <main className="grid min-h-screen place-items-center"><Spinner label="Checking your Mana session" /></main>;
  if (session.status === 'error') return <main className="mx-auto grid min-h-screen max-w-xl place-items-center p-6"><Card><CardContent className="space-y-4 p-6"><PageHeader title="Could not verify your session" description={session.message} /><Button onClick={() => window.location.reload()}>Try again</Button></CardContent></Card></main>;
  if (session.status === 'signed-out') return <main className="mx-auto grid min-h-screen max-w-md place-items-center p-6"><Card className="w-full"><CardContent className="space-y-5 p-6">
    <PageHeader title="Sign in to Mana" description="Use your Mana account to open the platform administrator workspace." />
    <form className="space-y-4" onSubmit={handleLogin}>
      <label className="block space-y-1.5 text-sm font-medium">Email or mobile number<Input autoComplete="username" required value={identifier} onChange={(event) => setIdentifier(event.target.value)} /></label>
      <label className="block space-y-1.5 text-sm font-medium">Password<Input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
    </form>
  </CardContent></Card></main>;
  return <PlatformWorkspace user={session.user} onLogout={() => void handleLogout()} busy={busy} />;
}
