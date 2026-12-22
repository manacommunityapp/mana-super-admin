# Mana Super Admin

Communities, Organisations, Users and the read-only Permissions matrix provide
Refresh/Retry controls with distinct loading, failure and empty-result states.
Obsolete responses are ignored after reload or navigation. Community and
organisation search/status filters apply to the complete returned directory;
user filters explicitly apply to the current server page of up to 50 accounts.
User pagination returns to a valid page if the total page count shrinks.

Subscriptions also provides Refresh/Retry. Add, Edit and Save controls are
disabled until subscription records and community choices have loaded
successfully, and while a save is running. Failed loads no longer appear as an
empty subscription directory. Browser verification confirmed Add subscription
is disabled when the backend directory request fails; no subscription was saved.

Local TypeScript and production builds passed. Browser checks verified user
directory retry, permission filter/clear behavior and directory navigation.
The running local backend still rejects the platform directory summary routes
with an ID conversion error. Successful directory-data checks need the backend
containing the platform summary endpoints; frontend recovery does not resolve
that server-side route mismatch.

Platform administration UI for authorised Mana super administrators.

## Available protected workflows

- Current-month business and revenue overview.
- Communities, organisations and users directories.
- Read-only role and menu permission matrix.
- Community SaaS subscription list and create/update workflow.
- Platform-wide read-only audit log search with filters and daily counts.
- Shared cookie-based sign-in, session restoration and portal access gate.

Subscription mutations call the backend's Super Admin-only API. The UI limits
billing periods and statuses to backend-supported values and does not allow a
subscription to be reassigned to another community while editing.

## Local development

Install the shared Mana packages from the workspace/package registry, set
`VITE_API_BASE_URL` in `.env.local`, then run `npm run dev`. The portal's
standalone dependencies have not yet been installed in this checkout.

- `/settings` — canonical module catalog, stored configuration and confirmed enable or disable actions for the selected community behind the strict Super Admin workspace gate. Changes depend on the backend required audit and community scope correction.
