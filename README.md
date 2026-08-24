# SnapBot

SnapBot is a multi-tenant website chatbot built with Next.js and Supabase. It
indexes organization knowledge, answers questions with cited retrieval, streams
responses to an embeddable widget, and records conversation and lead signals.

The public widget uses a secure, low-latency path: approved origins and signed
visitor sessions are checked before an atomic database preparation and usage
reservation. Responses stream over Server-Sent Events (SSE); durable history,
cache, retrieval logging, and qualification work complete afterwards through a
queue. The JSON chat endpoint remains available for compatible integrations.

## Features

- Embeddable, customizable website widget with streamed answers and citations.
- Organization-scoped knowledge imports, semantic search, and revision-aware
  answer caching.
- Encrypted per-user Gemini keys for BYOK accounts, plus centrally managed
  Gemini and Firecrawl keys for optional managed plans.
- Widget origin policy, short-lived signed sessions, layered rate limits, and
  reservation-based usage accounting.
- Conversation history, qualification, and lead scoring processed durably.
- Dashboard, team, billing, and API surfaces for multi-tenant deployments.

## Quick start

Requirements: Node.js 22, npm, and a Supabase project. The legacy plan split is
preserved: Free Trial and Growth Managed use the platform Gemini key, while
Growth BYOK users add their own Gemini key through **Settings → API Keys**.
Firecrawl remains a platform key configured through **Admin → Provider Keys**.
Do not put provider keys in client-side environment variables.

```powershell
npm install
Copy-Item .env.example .env.local
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
npm run supabase:types
npm run dev
```

Fill `.env.local` with your own Supabase URL, publishable key, secret key, and
strong `ENCRYPTION_SECRET` and `CRON_SECRET` values. Legacy anon and
service-role variable names remain temporary fallbacks. The file is ignored by
Git. Never commit real credentials.

For a complete first deployment, including approved widget origins and the
durable post-processing worker, read [the deployment guide](docs/PRODUCTION.md).

## Verification

Run the local quality gate before contributing:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm audit --omit=dev
```

## Deployment notes

- Apply the timestamped files in `supabase/migrations` in order.
- Set exact approved origins for every embedded widget. An empty approved-origin
  list deliberately disables browser access.
- Keep `SUPABASE_SECRET_KEY`, `ENCRYPTION_SECRET`, `CRON_SECRET`, and
  provider credentials server-only. `NEXT_PUBLIC_*` values are visible to the
  browser.
- Configure the post-processing worker after your deployment URL is known, as
  described in the deployment guide.

## Security

Please do not file public issues containing credentials, security vulnerabilities,
or customer data. Report security concerns privately to the repository owner
through GitHub's private security-reporting channel, or contact the maintainer
directly if that channel is unavailable.
