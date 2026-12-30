import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, EmptyState, Input, NotificationBanner, PageHeader, Spinner, StatCard } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

type AnyRec = Record<string, unknown>;
type VertTab = 'sports-meta' | 'jewellery';

function asList(v: unknown): AnyRec[] {
  if (Array.isArray(v)) return v as AnyRec[];
  if (v && typeof v === 'object') {
    const obj = v as { content?: unknown; data?: unknown };
    if (Array.isArray(obj.content)) return obj.content as AnyRec[];
    if (Array.isArray(obj.data)) return obj.data as AnyRec[];
  }
  return [];
}

function textOf(row: AnyRec, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val !== undefined && val !== null && String(val).trim() !== '') return String(val);
  }
  return '—';
}

export default function VerticalAdminPage() {
  const [tab, setTab] = useState<VertTab>('sports-meta');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ variant: 'success' | 'error'; text: string } | null>(null);

  const [sportsMeta, setSportsMeta] = useState<AnyRec[]>([]);
  const [jewellers, setJewellers] = useState<AnyRec[]>([]);
  const [vendorStatusFilter, setVendorStatusFilter] = useState('');

  const [sportName, setSportName] = useState('');
  const [sportIcon, setSportIcon] = useState('');
  const [sportFormats, setSportFormats] = useState('SINGLES, DOUBLES');

  const loadAll = useCallback(async () => {
    setLoading(true);
    const vendorUrl = vendorStatusFilter ? `/jewellery/vendors?status=${encodeURIComponent(vendorStatusFilter)}` : '/jewellery/vendors';
    const [sRes, jRes] = await Promise.allSettled([
      api.get<unknown>('/sports/meta'),
      api.get<unknown>(vendorUrl),
    ]);
    if (sRes.status === 'fulfilled') setSportsMeta(asList(sRes.value));
    if (jRes.status === 'fulfilled') setJewellers(asList(jRes.value));
    setLoading(false);
  }, [vendorStatusFilter]);

  useEffect(() => { void loadAll(); }, [loadAll]);

  async function runAction(msg: string, fn: () => Promise<unknown>) {
    setBusy(true);
    setNotice(null);
    try {
      await fn();
      setNotice({ variant: 'success', text: msg });
      await loadAll();
    } catch (err) {
      setNotice({ variant: 'error', text: err instanceof Error ? err.message : 'Request failed.' });
    } finally {
      setBusy(false);
    }
  }

  async function createSportMeta(e: FormEvent) {
    e.preventDefault();
    if (!sportName.trim()) return;
    const formats = sportFormats.split(',').map((s) => s.trim()).filter(Boolean);
    await runAction(`Sport "${sportName.trim()}" saved.`, async () => {
      await api.post('/sports/meta', {
        name: sportName.trim(),
        icon: sportIcon.trim() || undefined,
        formats,
        active: true,
      });
      setSportName('');
      setSportIcon('');
    });
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="Sports & Jewellery"
        description="Manage global sports catalog metadata/formats and verify registered jewellery vendors."
        actions={<Button variant="outline" size="sm" disabled={loading || busy} onClick={() => void loadAll()}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant={notice.variant} onDismiss={() => setNotice(null)}>{notice.text}</NotificationBanner> : null}

      <div className="grid gap-4 md:grid-cols-3">
        <StatCard label="Sports Metadata" value={loading ? '…' : String(sportsMeta.length)} />
        <StatCard label="Jewellery Vendors" value={loading ? '…' : String(jewellers.length)} />
        <StatCard label="Verified Jewellers" value={loading ? '…' : String(jewellers.filter((j) => Boolean(j.isVerified) || String(j.verificationStatus).toUpperCase() === 'VERIFIED').length)} />
      </div>

      <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[var(--border)] bg-[var(--card)] p-1">
        <Button size="sm" variant={tab === 'sports-meta' ? 'primary' : 'ghost'} onClick={() => setTab('sports-meta')}>Sports Metadata</Button>
        <Button size="sm" variant={tab === 'jewellery' ? 'primary' : 'ghost'} onClick={() => setTab('jewellery')}>Jewellery Vendors</Button>
      </div>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading vertical admin data" /></div> : null}

      {!loading && tab === 'sports-meta' ? (
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Add / Reactivate Sport</CardTitle></CardHeader>
            <CardContent>
              <form className="grid gap-3 md:grid-cols-4" onSubmit={(e) => void createSportMeta(e)}>
                <Input required placeholder="Sport name (e.g. Pickleball)" value={sportName} onChange={(e) => setSportName(e.target.value)} />
                <Input placeholder="Icon name / emoji" value={sportIcon} onChange={(e) => setSportIcon(e.target.value)} />
                <Input placeholder="Formats (comma-separated)" value={sportFormats} onChange={(e) => setSportFormats(e.target.value)} />
                <Button type="submit" disabled={busy}>Save Sport</Button>
              </form>
            </CardContent>
          </Card>

          <div className="grid gap-3 md:grid-cols-2">
            {sportsMeta.length === 0 ? (
              <Card className="md:col-span-2"><CardContent className="p-6"><EmptyState title="No sports metadata" description="Add sports above to enable tournament creation across communities." /></CardContent></Card>
            ) : sportsMeta.map((sp, idx) => {
              const id = String(sp.id ?? idx);
              const formats = Array.isArray(sp.formats) ? sp.formats.join(', ') : textOf(sp, 'formats');
              return (
                <Card key={id}>
                  <CardContent className="flex items-start justify-between gap-3 p-4 text-sm">
                    <div>
                      <p className="font-semibold text-[var(--foreground)]">{textOf(sp, 'name')} {sp.icon ? <span className="ml-1">{String(sp.icon)}</span> : null}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">Formats: {formats}</p>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction('Sport deactivated.', () => api.delete(`/sports/meta/${id}`))}>Remove</Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}

      {!loading && tab === 'jewellery' ? (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <select
              aria-label="Filter jewellery vendor status"
              className="mana-select"
              value={vendorStatusFilter}
              onChange={(e) => setVendorStatusFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              <option value="PENDING">PENDING</option>
              <option value="VERIFIED">VERIFIED</option>
              <option value="REJECTED">REJECTED</option>
            </select>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            {jewellers.length === 0 ? (
              <Card className="md:col-span-2"><CardContent className="p-6"><EmptyState title="No jewellery vendors" description="Registered jewellery shops will appear here for BIS hallmark & KYC verification." /></CardContent></Card>
            ) : jewellers.map((jv, idx) => {
              const id = String(jv.id ?? idx);
              const verified = Boolean(jv.isVerified) || String(jv.verificationStatus).toUpperCase() === 'VERIFIED';
              return (
                <Card key={id}>
                  <CardContent className="flex items-start justify-between gap-3 p-4 text-sm">
                    <div className="space-y-1">
                      <p className="font-semibold text-[var(--foreground)]">{textOf(jv, 'shopName', 'businessName')}</p>
                      <p className="font-mono text-xs text-[var(--muted-foreground)]">Owner: {textOf(jv, 'ownerName')} · {textOf(jv, 'phoneNumber')} · BIS: {textOf(jv, 'bisHallmarkLicense')}</p>
                      <Badge variant={verified ? 'success' : 'warning'}>{verified ? 'VERIFIED' : textOf(jv, 'verificationStatus')}</Badge>
                    </div>
                    <Button size="sm" variant="outline" disabled={busy} onClick={() => void runAction(verified ? 'Verification revoked.' : 'Jewellery vendor verified.', () => api.patch(`/jewellery/vendors/${id}/verify`, { verified: !verified }))}>
                      {verified ? 'Revoke' : 'Verify'}
                    </Button>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
