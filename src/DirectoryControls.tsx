import { Input } from '@manacommunityapp/ui-kit';

export default function DirectoryControls({ query, status, onQuery, onStatus, label }: { query: string; status: string; onQuery(value: string): void; onStatus(value: string): void; label: string }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">
        {label}
        <Input type="search" value={query} onChange={(event) => onQuery(event.target.value)} placeholder="Filter by keyword..." />
      </label>
      <label className="space-y-1 text-xs font-semibold text-[var(--foreground)]">
        Status
        <select className="mana-select block w-full" value={status} onChange={(event) => onStatus(event.target.value)}>
          <option value="all">All statuses</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </label>
    </div>
  );
}
