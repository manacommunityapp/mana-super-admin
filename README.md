# Mana Super Admin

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

- `/settings` — read-only canonical module catalog, aliases and stored configuration for a selected community, behind the strict Super Admin workspace gate. The view does not initialize module rows or change feature access. Privileged module toggles need central audit coverage before extraction.
