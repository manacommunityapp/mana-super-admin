import { useEffect, useState, type FormEvent } from 'react';
import { getPortalAccessRule } from '@manacommunityapp/auth-sdk';
import { PortalAccessProvider } from '@manacommunityapp/auth-sdk/react';
import { createAuthApi, ManaApiError, type StoredUser } from '@manacommunityapp/api-sdk';
import { AppShell, Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import CommunitiesPage from './CommunitiesPage';
import OrganizationsPage from './OrganizationsPage';
import UsersPage from './UsersPage';
import PermissionsPage from './PermissionsPage';
import RoleTemplatesPage from './RoleTemplatesPage';
import SubscriptionsPage from './SubscriptionsPage';
import OverviewPage from './OverviewPage';
import AuditLogsPage from './AuditLogsPage';
import PlatformSettingsPage from './PlatformSettingsPage';
import PlatformResiliencePage from './PlatformResiliencePage';
import PlatformAnalyticsPage from './PlatformAnalyticsPage';
import WorkforcePage from './WorkforcePage';
import CpnNetworkPage from './CpnNetworkPage';
import FreshPlatformPage from './FreshPlatformPage';
import PlatformCommsProvisionPage from './PlatformCommsProvisionPage';
import EducationSuperAdminPage from './EducationSuperAdminPage';
import QualityControlPage from './QualityControlPage';
import './index.css';

const portalName = 'Mana Platform Admin';
const auth = createAuthApi(api);
const superAdminRule = getPortalAccessRule('super-admin');
const navGroups = [{ id: 'platform', title: 'Platform', items: [
  { id: 'overview', label: 'Overview', href: '/' },
  { id: 'analytics', label: 'Analytics', href: '/analytics' },
  { id: 'communities', label: 'Communities', href: '/communities' },
  { id: 'organisations', label: 'Organisations', href: '/organisations' },
  { id: 'cpn', label: 'CPN Network', href: '/cpn' },
  { id: 'fresh-platform', label: 'Mana Fresh Hub', href: '/fresh-platform' },
  { id: 'workforce', label: 'Workforce & HRM', href: '/workforce' },
  { id: 'education', label: 'Education ERP', href: '/education' },
  { id: 'users', label: 'Users', href: '/users' },
  { id: 'role-templates', label: 'Role templates', href: '/role-templates' },
  { id: 'permissions', label: 'Menu permissions', href: '/permissions' },
  { id: 'subscriptions', label: 'Subscriptions', href: '/subscriptions' },
  { id: 'audit-logs', label: 'Audit logs', href: '/audit-logs' },
  { id: 'qa-control', label: 'Quality Control', href: '/qa-control' },
  { id: 'platform-ops', label: 'FinOps & Recovery', href: '/platform-ops' },
  { id: 'comms-provision', label: 'Provisioning, Comms & DPDP', href: '/comms-provision' },
  { id: 'settings', label: 'Platform Settings', href: '/settings' },
] }];

const routeIds: Record<string, string> = { '/': 'overview', '/analytics': 'analytics', '/communities': 'communities', '/organisations': 'organisations', '/cpn': 'cpn', '/fresh-platform': 'fresh-platform', '/workforce': 'workforce', '/education': 'education', '/users': 'users', '/role-templates': 'role-templates', '/permissions': 'permissions', '/subscriptions': 'subscriptions', '/audit-logs': 'audit-logs', '/qa-control': 'qa-control', '/platform-ops': 'platform-ops', '/comms-provision': 'comms-provision', '/settings': 'settings' };
function normalizedPath(pathname: string): string { return pathname.replace(/\/+$/, '') || '/'; }
function routeId(pathname: string): string | null {
  const path = normalizedPath(pathname);
  if (path === '/analytics' || path.startsWith('/analytics/')) return 'analytics';
  return routeIds[path] ?? null;
}
type Session = { status: 'loading' } | { status: 'signed-out' } | { status: 'ready'; user: StoredUser } | { status: 'error'; message: string };
function errorMessage(error: unknown): string { return error instanceof Error ? error.message : 'Something went wrong. Please try again.'; }

function PlatformWorkspace({ user, onLogout, busy }: { user: StoredUser; onLogout(): void; busy: boolean }) {
  const [pathname, setPathname] = useState(() => normalizedPath(window.location.pathname));
  const [activeItemId, setActiveItemId] = useState(() => routeId(window.location.pathname) ?? 'overview');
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
        brand={<span className="font-bold text-emerald-700">Mana</span>}
        portalName={portalName}
        activeItemId={activeItemId}
        navGroups={navGroups}
        onNavigate={navigate}
        headerActions={<div className="flex items-center gap-3"><Badge variant="success">Super Admin</Badge><Button variant="outline" size="sm" onClick={onLogout} disabled={busy}>Sign out</Button></div>}
      >
        {activeItemId === 'analytics' ? <PlatformAnalyticsPage pathname={pathname} onNavigate={(href) => navigate({ href })} /> : activeItemId === 'communities' ? <CommunitiesPage /> : activeItemId === 'organisations' ? <OrganizationsPage /> : activeItemId === 'cpn' ? <CpnNetworkPage /> : activeItemId === 'fresh-platform' ? <FreshPlatformPage /> : activeItemId === 'workforce' ? <WorkforcePage /> : activeItemId === 'education' ? <EducationSuperAdminPage /> : activeItemId === 'users' ? <UsersPage /> : activeItemId === 'role-templates' ? <RoleTemplatesPage /> : activeItemId === 'permissions' ? <PermissionsPage /> : activeItemId === 'subscriptions' ? <SubscriptionsPage /> : activeItemId === 'audit-logs' ? <AuditLogsPage /> : activeItemId === 'qa-control' ? <QualityControlPage /> : activeItemId === 'platform-ops' ? <PlatformResiliencePage /> : activeItemId === 'comms-provision' ? <PlatformCommsProvisionPage /> : activeItemId === 'settings' ? <PlatformSettingsPage /> : <OverviewPage />}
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
