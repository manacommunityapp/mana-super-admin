import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { createAutomationApi, createEcosystemApi, createNodApi, NOD_PORTAL_PROFILES, type AutomationFeedModerationResult } from '@manacommunityapp/api-sdk';
import type { CpnDirectoryProfile, CpnPostSummary } from '@manacommunityapp/types';
import { Badge, Button, Card, CardContent, Input, NodControlPanel, NotificationBanner, PageHeader, Spinner, Textarea } from '@manacommunityapp/ui-kit';
import { api } from './lib/api';
import { LoadProblemsBanner } from './lib/LoadProblemsBanner';
import { countOf, NO_PROBLEMS, trackLoads } from './lib/loadProblems';

const eco = createEcosystemApi(api);
const automationApi = createAutomationApi();
const nodApi = createNodApi({ portal: 'super-admin' });
const nodProfile = NOD_PORTAL_PROFILES['super-admin'];

export default function CpnNetworkPage() {
  const [feed, setFeed] = useState<CpnPostSummary[]>([]);
  const [directory, setDirectory] = useState<CpnDirectoryProfile[]>([]);
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [problems, setProblems] = useState(NO_PROBLEMS);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [modByAi, setModByAi] = useState(false);
  const [modResult, setModResult] = useState<AutomationFeedModerationResult | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const loads = trackLoads();
      const [f, d] = await Promise.all([
        loads.load('the feed', eco.getCpnFeed(), []),
        loads.load('the directory', eco.getCpnDirectory(), []),
      ]);
      setFeed(Array.isArray(f) ? f : []);
      setDirectory(Array.isArray(d) ? d : []);
      setProblems(loads.problems());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function publish(event: FormEvent) {
    event.preventDefault();
    if (!content.trim()) return;
    setBusy(true);
    setNotice('');
    setError('');
    try {
      // The feed stores one text, so the headline becomes its first line.
      await eco.createCpnPost({ content: [title.trim(), content.trim()].filter(Boolean).join('\n\n') });
      setTitle('');
      setContent('');
      setNotice('CPN broadcast published.');
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Could not publish the update.');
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
      {loading ? null : <LoadProblemsBanner problems={problems} onRetry={() => void load()} />}
      {error ? <NotificationBanner variant="error">{error}</NotificationBanner> : null}
      {notice ? <NotificationBanner variant="success">{notice}</NotificationBanner> : null}

      <Card><CardContent className="space-y-3 p-5">
        <h2 className="text-sm font-bold text-[var(--foreground)]">Publish network update</h2>
        <form className="space-y-3" onSubmit={publish}>
          <Input placeholder="Headline (optional)" value={title} onChange={(e) => setTitle(e.target.value)} />
          <Textarea required rows={2} placeholder="Share announcement across CPN network..." value={content} onChange={(e) => setContent(e.target.value)} />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={busy || !content.trim()} onClick={() => void (async () => {
              setBusy(true);
              try {
                const res = await automationApi.moderateFeedContent({ content: content.trim() });
                setModResult(res.data);
                setModByAi(res.status === 'success');
              } finally { setBusy(false); }
            })()}>AI Moderate Post</Button>
            <Button type="submit" size="sm" disabled={busy}>Publish CPN post</Button>
          </div>
          {modResult ? (
            <p className="rounded-lg border border-[var(--primary)]/30 bg-[var(--mana-accent-soft)] p-2.5 text-xs text-[var(--foreground)]">
              {modByAi
                ? <>AI Moderation: <strong>{modResult.approved ? 'APPROVED' : 'FLAGGED'}</strong> · {modResult.guidance}</>
                : <>AI moderation is not available right now. A simple word check {modResult.flags.length ? 'found words that need a review' : 'found nothing, but the post has not been moderated'}.</>}
            </p>
          ) : null}
        </form>
      </CardContent></Card>

      {loading ? <div className="grid min-h-40 place-items-center"><Spinner label="Loading CPN network" /></div> : (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card><CardContent className="space-y-2.5 p-5">
            <h2 className="text-sm font-bold text-[var(--foreground)]">CPN Feed ({countOf(problems, feed.length, 'the feed')})</h2>
            {feed.map((p) => (
              <div key={p.id} className="mana-card-subtle p-3 text-sm">
                {p.title ? <div className="font-semibold text-[var(--foreground)]">{p.title}</div> : null}
                <p className="text-[var(--muted-foreground)]">{p.content}</p>
              </div>
            ))}
          </CardContent></Card>
          <Card><CardContent className="space-y-2.5 p-5">
            <h2 className="text-sm font-bold text-[var(--foreground)]">Network Directory ({countOf(problems, directory.length, 'the directory')})</h2>
            {directory.map((d) => (
              <div key={d.id} className="mana-card-subtle flex items-center justify-between p-3 text-sm">
                <span><strong className="text-[var(--foreground)]">{d.name}</strong> {d.headline ? <span className="text-[var(--muted-foreground)]">· {d.headline}</span> : ''}</span>
                <Badge>{d.communityName || 'Partner'}</Badge>
              </div>
            ))}
          </CardContent></Card>
        </div>
      )}

      <NodControlPanel
        client={nodApi}
        appId={nodProfile.id}
        portalName={nodProfile.name}
        skillName={nodProfile.skill}
        defaultWorkflow={nodProfile.defaultWorkflows[0]}
        guardrails={nodProfile.guardrails}
      />
    </div>
  );
}
