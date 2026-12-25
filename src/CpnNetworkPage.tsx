import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createEcosystemApi, type AutomationFeedModerationResult } from '@manacommunityapp/api-sdk';
import type { CpnDirectoryProfile, CpnPostSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';

const eco = createEcosystemApi(api);
const automationApi = createAutomationApi();

export default function CpnNetworkPage() {
  const [feed, setFeed] = useState<CpnPostSummary[]>([]);
  const [directory, setDirectory] = useState<CpnDirectoryProfile[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [modResult, setModResult] = useState<AutomationFeedModerationResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [f, d] = await Promise.all([
        eco.getCpnFeed().catch(() => []),
        eco.getCpnDirectory().catch(() => []),
      ]);
      setFeed(Array.isArray(f) ? f : []);
      setDirectory(Array.isArray(d) ? d : []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setBusy(true);
    try {
      await eco.createCpnPost({ title: title.trim() || undefined, content: content.trim() });
      setTitle('');
      setContent('');
      setNotice('CPN broadcast published.');
      await load();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="CPN Cross-Platform Network"
        description="Manage cross-community business network directory, federation updates, and CPN posts."
        actions={<Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>Refresh</Button>}
      />
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="font-semibold">Publish network update</h2>
        <form className="space-y-3" onSubmit={publish}>
          <Input placeholder="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea required rows={2} placeholder="Share announcement across CPN network..." value={content} onChange={(e) => setContent(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy || !content.trim()} onClick={() => void (async () => {
              setBusy(true);
              try {
                const res = await automationApi.moderateFeedContent({ content: content.trim() });
                setModResult(res.data);
              } finally { setBusy(false); }
            })()}>AI Moderate Post</Button>
            <Button type="submit" size="sm" disabled={busy}>Publish CPN post</Button>
          </div>
          {modResult ? (
            <p className="rounded-lg border border-indigo-200 bg-indigo-50 p-2.5 text-xs text-indigo-900">
              AI Moderation: <strong>{modResult.approved ? 'APPROVED' : 'FLAGGED'}</strong> · {modResult.guidance}
            </p>
          ) : null}
        </form>
      </CardContent></Card>

      {loading ? <Spinner label="Loading CPN network" /> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">CPN Feed ({feed.length})</h2>
            {feed.map((p) => (
              <div key={p.id} className="rounded border p-3 text-sm">
                {p.title ? <div className="font-semibold">{p.title}</div> : null}
                <p className="text-slate-600">{p.content}</p>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-2 p-5">
            <h2 className="font-semibold">Network Directory ({directory.length})</h2>
            {directory.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded border p-3 text-sm">
                <span><strong>{d.name}</strong> {d.headline ? `· ${d.headline}` : ''}</span>
                <Badge>{d.communityName || 'Partner'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}
    </div>
  );
}
