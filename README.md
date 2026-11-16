# Krishna Tracer

Krishna Tracer is a React/Vite storefront with an Express API. It supports local JSON-backed development and a Vercel deployment backed by Supabase. Cashfree remains the only online payment provider.

## Local development

**Prerequisite:** Node.js 20 or newer.

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Keep `PERSISTENCE_PROVIDER=local` for the local JSON database. Set a random `JWT_SECRET` with at least 32 characters. Set `ADMIN_USERNAME` and a unique `ADMIN_INITIAL_PASSWORD` (at least 12 characters) in `.env` or `.env.local`; they are used only if a new local database must be created. Production uses Supabase Auth by default; optional environment-backed admin sign-in is documented below.
4. Start with `npm run dev`; open `http://localhost:3000`.

The existing local catalog and records remain in `data/database.json`. Do not replace this file to initialize Supabase. The one-time import command intentionally stops if the remote store already contains catalog or order data.

## Supabase and Vercel setup

1. Reuse the Supabase project already connected to this website, if one exists. If there is no existing project, create exactly one project for the entire Krishna Tracer website. Do not create separate projects for authentication, data, or media.
2. In that same project, configure an administrator account in Supabase Auth and run the SQL files in timestamp order. On a fresh project, run [`supabase/migrations/20260601000000_store_state.sql`](./supabase/migrations/20260601000000_store_state.sql), then [`supabase/migrations/20261111000100_store_state_delete_guard.sql`](./supabase/migrations/20261111000100_store_state_delete_guard.sql). The second file updates only the atomic state-write function for Supabase-compatible guarded deletes; it does not recreate tables or buckets. If the first migration has already been applied, run only the second file.
3. Set these server-side environment variables in `.env.local` for import and in Vercel Project Settings for deployment:
   - `PERSISTENCE_PROVIDER=supabase`
   - `SUPABASE_URL`
   - `SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` — secret; never expose in frontend variables.
   - `SUPABASE_ADMIN_EMAILS` — comma-separated allowlist of administrator email addresses.
   - `PUBLIC_BASE_URL` — the deployed HTTPS origin used by Cashfree callbacks.
4. Import the existing local catalog once with `npm run import:catalog`. The importer excludes the local admin credential hash and refuses to overwrite a non-empty Supabase store.
5. By default, create or invite only the intended admin users in Supabase Auth. Admin API requests are authorized server-side against the Supabase user endpoint and the allowlist. Alternatively, set `ADMIN_USERNAME`, `ADMIN_PASSWORD`, and a random `JWT_SECRET` (at least 32 characters) in Vercel to use one environment-backed admin account instead; this replaces Supabase Auth for admin sign-in, and password changes are made in Vercel settings. Sessions use HTTP-only cookies; the browser does not store an admin flag or service credential.
6. If using Supabase Auth for admin sign-in, in Supabase **Authentication → URL Configuration**, set the Site URL to the production origin and add `https://krishna-tracer.vercel.app/admin/reset-password` to the allowed redirect URLs. Admins can request a recovery email at `/admin/forgot-password`; reset links return to the production password-reset page.
7. Configure Cashfree sandbox environment variables as described below, then add the webhook URL `https://<your-domain>/api/webhooks/cashfree` in Cashfree.

Customer sign-in uses 8-digit Supabase email codes and separate HTTP-only cookies; it does not grant admin access. Verify production email delivery after deployment.

Google customer sign-in uses Supabase Auth with PKCE and exchanges the verified Supabase session for the same HTTP-only customer cookies. It uses the existing server-side `SUPABASE_URL` and `SUPABASE_ANON_KEY`; Google credentials do not belong in Vercel environment variables or frontend code.

Before enabling it, create a Google OAuth client of type **Web application** and add these Authorized JavaScript origins:

- `https://krishna-tracer.vercel.app`
- `http://localhost:3000`

Set its Authorized redirect URI to the Supabase callback for the current project: `https://dswxpjzhvkrmzpgmldzq.supabase.co/auth/v1/callback`.

In Supabase **Authentication → Providers → Google**, enable Google and enter the Web client ID and secret. In **Authentication → URL Configuration**, keep the production Site URL as `https://krishna-tracer.vercel.app` and allow these app callback URLs:

- `https://krishna-tracer.vercel.app/account**`
- `http://localhost:3000/account**`

The Supabase Auth callback is the same hosted project callback for local and production app sign-ins. After deployment, verify that `/api/customer/auth/google/config` reports the expected Supabase project and that Google is enabled.

The Supabase database is the durable source of truth. Writes use a revision-checked transaction and synchronously update the relational tables, including stock reservations and payment records, so concurrent server instances cannot both reserve the same inventory snapshot. Public browser requests do not receive order/customer data or direct database credentials. Product media uploads use the service-role API and the public read-only `product-media` bucket.

## Products, shipping and Cashfree

Catalog prices and stock are intentionally not invented. Products remain unavailable for online checkout until an administrator enters accurate regular price, optional lower sale price, stock, selling unit, quantity minimum/step, and enables online purchasing.

Before accepting checkout:

1. In admin **Website Settings → Delivery & Payments**, enter the actual delivery charge, any free-shipping threshold, and the applicable tax rates. Checkout accepts valid six-digit Indian PIN codes and blocks payment when delivery configuration is missing.
2. Configure accurate product prices, stock, units and policies.
3. Start with `CASHFREE_MODE=sandbox` and set `CASHFREE_CLIENT_ID`, `CASHFREE_CLIENT_SECRET`, and `PUBLIC_BASE_URL` in the server environment. Keep Cashfree credentials off the client.
4. Confirm the Cashfree webhook reaches `/api/webhooks/cashfree`. Webhook signatures are verified using the raw request body; payment status is reconciled with Cashfree before an order is marked Paid.

Production payments require `CASHFREE_MODE=production`, `CASHFREE_LIVE_ENABLED=true`, `CASHFREE_LIVE_CHECKLIST_COMPLETED=true`, production credentials, HTTPS callbacks, valid store shipping/tax/product configuration, and successful merchant-side verification. Live payments are not enabled by this implementation task.

Orders preserve item and address snapshots, payment state, fulfilment state and verified payment records. Failed payment events release active reservations; expired holds no longer count against available stock. Order status URLs use a random guest token. Admin order access and fulfilment edits require an authorized administrator. No email, courier, or WhatsApp API integration is used.

## Deployment and configuration

Vercel serves the Vite build and routes `/api/*` through the Express function in [`api/[...path].ts`](./api/%5B...path%5D.ts). The SPA fallback supports direct visits and refreshes; unknown paths are rendered by the existing custom 404 page. Set all runtime variables in Vercel Project Settings. Never commit `.env.local` or any real credential.

Variable names (server-side unless noted):

- `PERSISTENCE_PROVIDER`
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `SUPABASE_ADMIN_EMAILS`
- `JWT_SECRET` — local JSON mode and optional environment-backed admin sessions.
- `ADMIN_USERNAME`, `ADMIN_INITIAL_PASSWORD` — initial local DB only.
- `ADMIN_PASSWORD` — optional environment-backed admin password; when set, also configure `ADMIN_USERNAME` and a random `JWT_SECRET` (at least 32 characters). Keep it server-side; never use a `VITE_` prefix.
- `CASHFREE_MODE`
- `CASHFREE_CLIENT_ID`
- `CASHFREE_CLIENT_SECRET`
- `CASHFREE_LIVE_ENABLED`
- `CASHFREE_LIVE_CHECKLIST_COMPLETED`
- `PUBLIC_BASE_URL`

`.env.example` contains placeholders only. Do not request or share secret values in chat.

The production deployment uses the private GitHub repository `Harsh60264/krishna-tracer-website` and the Vercel project `krishna-tracer`. Production builds from `main` with the Vite preset, `npm ci`, `npm run build`, and `dist` output. The stable site URL is <https://krishna-tracer.vercel.app>; `PUBLIC_BASE_URL` is configured to that HTTPS origin.

Vercel production uses the existing Supabase project and stores its runtime configuration server-side. Local JSON databases, backups, and uploads are excluded from Git. Cashfree is configured for sandbox only, live payment flags are disabled, and sandbox credentials are not yet configured; online payments remain unavailable until sandbox credentials and webhook delivery are verified.

## Validation

- `npm run lint` — TypeScript validation, including the Vercel function entry point.
- `npm run build` — production Vite build.
- `vercel build --yes --environment production` — Vercel production build, including the Express function.
- `npm run import:catalog` — guarded, one-time import using `.env.local`.
