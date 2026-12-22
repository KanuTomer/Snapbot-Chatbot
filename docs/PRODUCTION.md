# SnapBot deployment guide

This guide deploys a new SnapBot environment. It does not contain credentials,
project references, preview URLs, or customer data. Use a separate Supabase
project and Vercel environment for development, staging, and production.

## 1. Prepare Supabase

1. Create a Supabase project in a region close to your application functions.
2. Copy `.env.example` to an ignored `.env.local` and add that project's URL,
   publishable key, secret key, and a strong random `ENCRYPTION_SECRET`.
3. Link the local repository and apply the canonical migration chain:

   ```powershell
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push --dry-run
   npx supabase db push
   npm run supabase:types
   npx supabase db lint --linked --schema public
   ```

   Apply only the timestamped files in `supabase/migrations`.

## 2. Create the first admin

There is no public sign-up. Only people in the `staff` table can use the
dashboard, and it starts empty.

1. In Supabase, turn off **Allow new users to sign up** in the Authentication
   settings.
2. Under **Authentication → Users**, add a user with your email and a strong
   password, and mark the email as confirmed.
3. In the SQL editor, add the same email in lowercase:

   ```sql
   insert into public.staff (email, role) values ('you@example.com', 'admin');
   ```

After the app is running, invite everyone else from **Admin → Team**. For the
invitation and password-reset links to work, set your app's origin as the Site
URL and allow `YOUR_ORIGIN/auth/**` as a redirect URL in Supabase.

## 3. Configure application variables

Set these in your host's encrypted environment-variable settings. Never commit
real values or expose server-only variables through `NEXT_PUBLIC_*` names.

| Variable | Purpose |
|---|---|
| `NEXT_PUBLIC_APP_URL` | Exact public application origin, with no path or trailing slash. |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase publishable key. The legacy anon variable remains a temporary fallback. |
| `SUPABASE_SECRET_KEY` | Server-only Supabase secret key. The legacy service-role variable remains a temporary fallback. |
| `ENCRYPTION_SECRET` | Stable server-only secret used to encrypt provider keys at rest. Do not rotate it without a provider-key re-encryption plan. |
| `CRON_SECRET` | Unique server-only secret of at least 32 random characters for internal workers. |
| `WIDGET_ALLOWED_ORIGINS` | Optional legacy CORS fallback. Per-organization approved origins remain authoritative. |
| `PROVIDER_ALERT_EMAIL` | Optional extra recipient for provider-error alerts, which already go to every active admin. |

Email alerts to admins need both `RESEND_API_KEY` and `EMAIL_FROM`. The other
optional variables are described in `.env.example`.

Add an OpenAI or Gemini key, and a Firecrawl key, in the dashboard after an admin
signs in, under **Admin → AI and keys**. One AI provider is active at a time.
Their search indexes are not compatible, so after switching, re-index every
project that has knowledge. Keys are validated, then encrypted in the
database; they are not environment variables.

## 4. Deploy the application

1. Import the repository into your preferred Next.js host or build it with
   `npm run build`.
2. Keep server functions and Supabase geographically close when your host
   supports regional functions. `vercel.json` selects `bom1`; change it only if
   you intentionally deploy the application and database in another region.
3. Set `NEXT_PUBLIC_APP_URL` to the final deployed origin and redeploy.
4. Confirm the deployed health pages, authentication flows, and dashboard load
   without exposing server-only configuration.

## 5. Configure each widget organization

1. In the organization widget settings, add each exact embedded-site origin to
   `approved_origins`. HTTPS is required except for explicit local development
   origins. An empty list disables browser widget access by design.
2. Publish the widget configuration, then embed the generated widget script on
   the approved site.
3. Verify a visitor receives streamed text and safe public citations. The JSON
   widget endpoint remains available for integrations that do not use streaming.

## 6. Configure durable post-processing

The migration installs secure queue functions; configure the worker only after
the application URL and `CRON_SECRET` exist. Create an ignored local file from
`scripts/chat-postprocess-cron.env.example`, then set:

- the expected Supabase project reference;
- the exact deployed application origin;
- the same `CRON_SECRET` used by the application; and
- an optional host automation-bypass secret only when deployment protection
  requires one. Leave it blank for a public isolated pilot.

Run:

```powershell
npm run cron:chat -- configure
npm run cron:chat -- status
```

Confirm the status is healthy before relying on queued history, cache writes,
retrieval logging, and qualification. The status output is redacted; do not add
tokens to SQL migrations or support tickets.

## 7. Release smoke test

Use synthetic knowledge and a dedicated test organization:

1. Ask a knowledge question and confirm streamed text, correct citations, and
   one usage event.
2. Repeat it and confirm a cache hit with a faster visible response.
3. Ask an unsupported question and confirm a safe fallback with no internal
   error details.

Then confirm the queue drains and a following turn sees the expected history
and lead state. Include one correction-and-recall turn to confirm current-chat
memory remains private to the active session.

## 8. Before production

Run the full local quality gate, verify migrations and RLS in the target
project, and test the exact origins that will host the widget. Rotate any
credential accidentally exposed outside the encrypted deployment environment.
