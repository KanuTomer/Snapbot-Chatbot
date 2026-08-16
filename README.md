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
- Encrypted Gemini and Firecrawl provider keys managed in the admin UI.
- Widget origin policy, short-lived signed sessions, layered rate limits, and
  reservation-based usage accounting.
- Conversation history, qualification, and lead scoring processed durably.
- Dashboard, team, billing, and API surfaces for multi-tenant deployments.

## Quick start

Requirements: Node.js 20 or later, npm, and a Supabase project. A Gemini API
key is configured after sign-in through **Admin → Provider Keys**; do not put
provider keys in client-side environment variables.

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

Fill `.env.local` with your own Supabase URL, anon key, service-role key, and
strong `ENCRYPTION_SECRET` and `CRON_SECRET` values. The file is ignored by
Git. Never commit real credentials.

For a complete first deployment, including approved widget origins and the
durable post-processing worker, read [the deployment guide](docs/PRODUCTION.md).

## Architecture and verification

- [Architecture reference](docs/workingDoc.md)
- [Improvement report](docs/CHATBOT_IMPROVEMENTS_REPORT.md)
- [Benchmark guide](docs/BENCHMARK.md) — optional engineering evaluation;
  the three-question synthetic smoke test is the normal quick check.
- [Legacy migration archive](supabase/legacy-migrations/README.md) — audit
  material only; new installations use `supabase/migrations`.

Run the local quality gate before contributing:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
npm audit --omit=dev
```

## Deployment notes

- Apply the timestamped files in `supabase/migrations` in order. Do not run the
  legacy migration archive against a new project.
- Set exact approved origins for every embedded widget. An empty approved-origin
  list deliberately disables browser access.
- Keep `SUPABASE_SERVICE_ROLE_KEY`, `ENCRYPTION_SECRET`, `CRON_SECRET`, and
  provider credentials server-only. `NEXT_PUBLIC_*` values are visible to the
  browser.
- Configure the post-processing worker after your deployment URL is known, as
  described in the deployment guide.

## Security

Please do not file public issues containing credentials, security vulnerabilities,
or customer data. Report security concerns privately to the repository owner
through GitHub's private security-reporting channel, or contact the maintainer
directly if that channel is unavailable.

## License

No license file is currently included. Add an explicit license before treating
this repository as reusable open-source software.
