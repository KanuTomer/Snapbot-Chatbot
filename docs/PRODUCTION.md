# SnapBot Mumbai Preview Handoff

Use this checklist to replace the legacy chatbot with the optimized build in a
**Mumbai Preview only**. Do not promote the Preview to production, change the
live bot, or touch the Seoul Supabase project as part of this process.

The source of truth is the `main` branch, commit `c4a4642`. The preview must
use Vercel Mumbai (`bom1`, already set in `vercel.json`) and the existing
Mumbai Supabase project.

For a product and architecture reference, see [workingDoc.md](./workingDoc.md).
For the benchmark result, see [CHATBOT_IMPROVEMENTS_REPORT.md](./CHATBOT_IMPROVEMENTS_REPORT.md).

## 1. Verify the database before deployment

From the repository root, link only the Mumbai project and run:

```powershell
npx supabase migration list --linked
npx supabase db lint --linked --schema public
```

Every local timestamped migration must have an identical remote entry. The
current Mumbai project is already aligned. Do not run `supabase db reset`, do
not recreate the project, and do not use the old legacy SQL files as a new
migration source.

## 2. Configure the Vercel Preview environment

Store values in Vercel's Preview environment or the team's password manager;
never commit them to `.env*` files.

| Variable | Required value / rule |
|---|---|
| `NEXT_PUBLIC_APP_URL` | The exact `https://<preview>.vercel.app` origin, without a path or trailing slash. |
| `NEXT_PUBLIC_SUPABASE_URL` | Existing Mumbai project URL only. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Existing Mumbai project's anon key. |
| `SUPABASE_SERVICE_ROLE_KEY` | Existing Mumbai project's service-role key. Server-only. |
| `ENCRYPTION_SECRET` | The **existing Mumbai value exactly**. Changing it makes encrypted Gemini/Firecrawl keys unreadable. Server-only. |
| `CRON_SECRET` | A new random value of at least 32 characters. It protects Vercel and queue-worker cron routes. Server-only. |
| `BENCHMARK_ACCESS_TOKEN` | A new random value of at least 24 characters for Preview access and benchmark timing. Do not set it in production. |
| `WIDGET_ALLOWED_ORIGINS` | Exact Preview origin; this is only a legacy CORS fallback. The database origin policy remains authoritative. |
| `PROVIDER_ALERT_EMAIL` | Optional explicit operations mailbox. If unset, provider alerts are intentionally not sent. |

Copy the existing Razorpay, Resend, email, Telegram, and other integration
variables only when those features are being exercised in the Preview. Keep
`VERCEL_ENV` unmanaged; Vercel sets it automatically.

## 3. Configure the widget and provider in Mumbai

1. In the organization widget settings, add the exact Preview origin to
   `approved_origins`. An empty list disables browser widget access.
2. In **Admin → Provider Keys**, confirm the Gemini provider is active and has
   status **valid**. The platform key is encrypted in the database, not stored
   as a Vercel environment variable.
3. Keep the model on `gemini-3.5-flash-lite`.

## 4. Configure and check durable post-processing

The chat queue must call the Preview worker every minute. On the deployment
operator's machine, create an uncommitted `.env.chat-postprocess.local` from
[`scripts/chat-postprocess-cron.env.example`](../scripts/chat-postprocess-cron.env.example):

- `CHAT_POSTPROCESS_EXPECTED_PROJECT_REF` must be the Mumbai project reference.
- `CHAT_POSTPROCESS_WORKER_ORIGIN` must be the exact Preview origin.
- `CHAT_POSTPROCESS_WORKER_TOKEN` must exactly equal Preview `CRON_SECRET`.
- Add `CHAT_POSTPROCESS_VERCEL_BYPASS` only if Vercel Deployment Protection is enabled.

Then run:

```powershell
npm run cron:chat -- configure
npm run cron:chat -- status
```

The status must report configured and healthy before acceptance testing.

## 5. Three-question acceptance smoke test

Use the checked-in
[`scripts/evaluation-questions.preview-smoke.synthetic.json`](../scripts/evaluation-questions.preview-smoke.synthetic.json)
fixture with synthetic data, and wait about nine seconds between questions so
the free Gemini quota has room for background qualification.

1. Ask one knowledge question. Verify streamed text appears, citations are
   correct, and one usage reservation is created.
2. Repeat that exact question. Verify it is a cache hit and visible text arrives
   in under one second.
3. Ask one no-answer question. Verify a safe user-facing fallback with no raw
   internal error.

After the final turn, confirm the queue drains, the next turn sees the updated
conversation/lead state, and each successful reply produced one charge only.
If a check fails, remove the new Preview/embed route and keep the legacy bot in
place.

## Completion criteria

- `npm test`, `npm run typecheck`, `npm run lint`, `npm run build`, and
  `npm audit --omit=dev` pass.
- Migration list and database lint are clean for Mumbai.
- The Preview build uses `bom1`, has the correct approved origin, and can
  decrypt the active provider key.
- The three-question smoke test passes without `service_unavailable`, duplicate
  billing, or stalled queue work.
