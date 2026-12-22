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

- `/settings` — canonical module catalog, stored configuration and confirmed enable or disable actions for the selected community behind the strict Super Admin workspace gate. Changes depend on the backend required audit and community scope correction.
