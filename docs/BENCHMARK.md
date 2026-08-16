# Optional hosted architecture benchmark

This is an engineering evaluation runbook, not a required installation step.
It compares a preserved prior JSON implementation with the optimized SSE
architecture on equivalent synthetic previews. For normal development and
deployment checks, use the [fast three-question diagnostic](#fast-three-question-diagnostic)
instead. Local results are useful diagnostics, but they are not accepted as
proof of hosted improvement.

## What the tooling measures

For every turn, the runner records:

- response-header arrival (TTFB), first visible text (TTFT), and complete response time;
- exact visible text, sanitized citations, response kind, availability, HTTP/SSE errors, and expectation failures;
- request ID, `X-Vercel-Id`, stream marker, observed cache status, generic `Server-Timing`, and authorized preview timing details;
- session setup time and whether an optional session token was returned, without storing visitor IDs, session IDs, widget keys, service-role keys, or tokens.

Every runner request can cross two independent preview gates: Vercel Deployment
Protection through `x-vercel-protection-bypass`, followed by SnapBot's
application-level `X-Benchmark-Token`. Both values are supplied only from the
ignored local runner environment and are redacted from failures. Neither value
is copied into raw JSON, Markdown, progress logs, or run metadata. A fail-closed
artifact check aborts the run before writing or printing output if an endpoint
ever echoes either configured credential.

For legacy JSON, first visible text is the time at which the complete JSON answer is available. For SSE, it is the first non-empty `delta` event. The runner forwards a session token, when supplied by a preview, through the same `X-Widget-Session` header used by the embedded widget.

Raw artifacts contain synthetic questions and exact answers, so they are written below ignored `.benchmark/`. The Markdown report contains aggregates and failures only.

The complete 360-turn protocol below is optional and intended for formal
architecture comparisons. With Gemini's free tier it can take more than 500
generation requests, so run it in quota windows if necessary. Never disable
qualification or silently retry quota failures into a measured block.

## 1. Preserve and stage the original archive

The public repository does not contain the prior archive. Keep an untouched ZIP
outside the repository and save its SHA-256 separately if you need a controlled
legacy comparison.

From `C:\Kanu\Kanu(D)\SnapBot-main`:

```powershell
Get-FileHash -Algorithm SHA256 -LiteralPath 'C:\path\to\original-snapbot.zip'

.\scripts\setup-legacy-benchmark.ps1 `
  -ArchivePath 'C:\path\to\original-snapbot.zip' `
  -ExpectedSha256 '64_HEX_CHARACTERS_FROM_THE_SAVED_HASH'
```

The script verifies the hash before and after extraction, never writes to the ZIP, refuses to overwrite an existing destination, and extracts only to ignored `.benchmark\legacy-control`. If no trustworthy original hash was recorded previously, a hash calculated now can detect later changes but cannot prove the archive's earlier provenance.

Make compatibility changes only in the extracted copy and record them. For a
fair test, limit them to the approved model, aligned function region, preview
environment wiring, and benchmark timing authorization. Do not alter the
original ZIP.

## 2. Create equivalent previews

Use two isolated Vercel Preview projects:

| Setting | Legacy preview | Candidate preview |
|---|---|---|
| Chat transport | Complete JSON | SSE streaming |
| Pipeline | Original archive or documented `legacy-control` | `optimized` |
| Function region | Same selected region | Same selected region |
| Supabase | Same synthetic project | Same synthetic project |
| Gemini | Same key and `gemini-3.5-flash-lite` | Same key and `gemini-3.5-flash-lite` |
| Runtime/resources | Identical | Identical |
| Feature flags | Enabled identically | Enabled identically |

`scripts/benchmark-preview.env.example` lists the required variable names. Enter secret values only through Vercel's encrypted environment-variable UI. Never prefix the service-role key, encryption secret, or benchmark token with `NEXT_PUBLIC_`.

If Deployment Protection is enabled, create an independent **Protection Bypass
for Automation** secret in each Vercel project. Store those values only as
`SNAPBOT_BENCH_LEGACY_VERCEL_PROTECTION_BYPASS` and
`SNAPBOT_BENCH_CANDIDATE_VERCEL_PROTECTION_BYPASS` in the ignored
`.env.benchmark`. The runner sends them in Vercel's recommended
`x-vercel-protection-bypass` header on session, chat, and warm-up requests. Do
not put them in preview application variables, URLs, query strings, source code,
or output artifacts, and do not reuse the SnapBot `BENCHMARK_ACCESS_TOKEN`.

The candidate preview must expose `/api/widget/chat/stream`; the legacy preview must preserve `/api/widget/chat`. Preview-only timing details may be returned through `X-Chat-Timing`, `X-Chat-Cache`, or an SSE `done` timing object, but only when `VERCEL_ENV=preview` and after a constant-time comparison of `X-Benchmark-Token` against `BENCHMARK_ACCESS_TOKEN`. Keep the token unset in production. Timing payloads must not contain prompts, answers, keys, encrypted values, tokens, user/session/visitor IDs, or database IDs.

Before measuring, confirm both deployment summaries show the same region. A
live production deployment is not a valid controlled baseline unless it uses
the same code, model, database region, data, and runtime configuration.

### Configure durable candidate post-processing

The candidate handles post-processing immediately when possible, then relies on a once-per-minute Supabase Cron recovery call. The migration installs the scheduler functions but intentionally does **not** create an active job: the preview URL and token do not exist until after deployment.

1. Set a strong `CRON_SECRET` on the candidate Vercel Preview deployment.
   In the candidate Vercel project's **Settings → Deployment Protection**, also
   create a dedicated **Protection Bypass for Automation** secret. Keep these
   two credentials different. Vercel also exposes its automation value to the
   deployment as `VERCEL_AUTOMATION_BYPASS_SECRET`; Supabase still needs an
   independently stored Vault copy so its outbound scheduler can send the
   required `x-vercel-protection-bypass` header.
2. Apply the pending database migration through the normal dry-run/push workflow.
3. Create ignored `.env.chat-postprocess.local` beside `.env.local`:

   ```powershell
   Copy-Item .\scripts\chat-postprocess-cron.env.example .\.env.chat-postprocess.local
   ```

   Fill the copied file locally:

   ```dotenv
   CHAT_POSTPROCESS_EXPECTED_PROJECT_REF=your-supabase-project-ref
   CHAT_POSTPROCESS_WORKER_ORIGIN=https://the-candidate-preview.vercel.app
   CHAT_POSTPROCESS_WORKER_TOKEN=the-exact-value-used-for-CRON_SECRET
   CHAT_POSTPROCESS_VERCEL_BYPASS=the-dedicated-vercel-automation-bypass-value
   ```

   `.env.local` must already contain `NEXT_PUBLIC_SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`. The origin must be the exact `https://<deployment>.vercel.app` Preview origin—no path, query, fragment, port, custom domain, or trailing endpoint path. This narrow allowlist prevents the privileged scheduler from becoming a general-purpose outbound request relay.

4. Configure or replace the named job, then inspect its redacted status:

   ```powershell
   npm run cron:chat -- configure
   npm run cron:chat -- status
   ```

5. Wait at least 75 seconds and run the status command again. Require
   `configured: true`, an active `* * * * *` job, three Vault secrets, and a
   successful 2xx HTTP dispatch before starting the long evaluation. Also
   inspect the redacted `reservationCleanup` and `postprocessQueue` aggregates:
   the expired-reservation backlog should drain, and `deadLetters.count` should
   remain zero for a clean benchmark.

The configuration RPC stores the complete worker URL, bearer token, and Vercel
automation-bypass value in [Supabase Vault](https://supabase.com/docs/guides/database/vault).
The named [Supabase Cron](https://supabase.com/docs/guides/cron) command contains
only `select private.dispatch_chat_postprocess_worker();`; it contains no runtime
URL or credential. Each minute the private dispatcher first refunds at most 100
expired chat reservations using the same subscription-first lock order as live
billing, then sends both protected HTTP headers to the worker. Post-processing
failures retry with backoff and are archived after 12 failed attempts; status
exposes counts and timestamps, never payloads or failure details. Only
`service_role` can configure, disable, or read this redacted status. Do not paste
a token into the SQL editor or a migration because literal SQL may be retained
in statement logs.

To pause recovery while retaining its Vault configuration:

```powershell
npm run cron:chat -- disable
```

When the candidate preview is permanently removed, delete the job and all three Vault entries:

```powershell
npm run cron:chat -- disable --delete-secrets
```

## 3. Configure the local runner

Create the ignored local configuration:

```powershell
Copy-Item .\scripts\benchmark-runner.env.example .\.env.benchmark
```

Fill `.env.benchmark` locally. Set `SNAPBOT_BENCH_EXPECTED_PROJECT_REF` and
`SNAPBOT_BENCH_SOURCE_ORG_ID` to your dedicated synthetic project and source
organization; fixture setup and settlement verification refuse a mismatched
Supabase URL. `SNAPBOT_BENCH_CONFIRM_SYNTHETIC_ORG_IDS` must list every
configured organization UUID exactly; otherwise cache deletion is refused. The
service role is used only to delete and count `chat_answer_cache` rows scoped to
those confirmed UUIDs. `SNAPBOT_BENCH_ALLOWED_HOSTS` must list the exact
isolated preview hostnames before the runner will send a request; this prevents
an accidental benchmark against production.

The two per-variant Vercel bypass variables are optional when Deployment
Protection is disabled and required when it is enabled. They are intentionally
separate because the legacy and candidate previews are different Vercel
projects. `.env.benchmark` is covered by `.gitignore`; never paste these values
into a command line or support message.

The default 9-second post-response delay is intentional. At 15 Gemini generation requests per minute, a knowledge reply plus deferred qualification can consume two requests. Do not run the variants concurrently. For the optional 360-turn protocol, ensure the synthetic subscription has at least 400 messages and credits.

## 4. Run the optional full benchmark

The runner defaults to the quick three-question, one-repetition diagnostic.
For the optional formal 360-turn protocol, explicitly set
`SNAPBOT_BENCH_QUESTION_FILE=scripts/evaluation-questions.30.synthetic.json`
and `SNAPBOT_BENCH_REPETITIONS=3` before running it.

```powershell
node --env-file=.env.local --env-file=.env.benchmark .\scripts\benchmark-chat-architectures.mjs
```

The driver performs three paired repetitions and alternates order:

1. legacy cold-cache → legacy warm-cache → candidate cold-cache → candidate warm-cache;
2. candidate cold-cache → candidate warm-cache → legacy cold-cache → legacy warm-cache;
3. legacy cold-cache → legacy warm-cache → candidate cold-cache → candidate warm-cache.

Before each cold run it deletes only the confirmed organization's answer-cache rows and verifies zero remain. The cold run primes the cache; the driver then waits for the expected cacheable answers before starting the warm run. A fresh visitor/session is created for every condition. Three non-mutating GET probes warm the function shell before measurement, so “cold” means answer-cache cold—not a Vercel cold start.

The run stops on a cold-run failure rather than publishing a misleading warm result. `SNAPBOT_BENCH_CONTINUE_ON_FAILURE=1` is available only for diagnostics. `SNAPBOT_BENCH_SKIP_CACHE_CONTROL=1` permits a non-rigorous smoke run, but that run cannot satisfy cache acceptance gates.

For an authoritative multi-day free-tier run, set a new non-secret `SNAPBOT_BENCH_RUN_FINGERPRINT` before the first block (for example, the paired preview deployment IDs). This prevents artifacts from an earlier deployment being mixed into the final report. To continue a stopped run after the next quota reset, retain that value and use:

```powershell
$env:SNAPBOT_BENCH_RESUME_DIR = '.benchmark\results\YOUR_RUN_DIRECTORY'
$env:SNAPBOT_BENCH_RESUME_RERUN_FAILED = '1' # only when replacing a failed block
node --env-file=.env.local --env-file=.env.benchmark .\scripts\benchmark-chat-architectures.mjs
```

The runner reuses only structurally matching zero-failure blocks. If a cold block is rerun, its dependent warm block is moved to `superseded\` and rerun as well. It will never overwrite a failed artifact without the explicit retry flag. After all twelve blocks exist, regenerate the aggregate without sending any requests:

```powershell
$env:SNAPBOT_BENCH_REPORT_ONLY_DIR = '.benchmark\results\YOUR_RUN_DIRECTORY'
node --env-file=.env.local --env-file=.env.benchmark .\scripts\benchmark-chat-architectures.mjs
```

Report-only mode fails closed unless all twelve blocks match the current previews, question set, controls, and optional run fingerprint. Its cached latency gate uses verified cache hits only.

Outputs are placed in `.benchmark\results\<timestamp>\`:

- numbered raw JSON for every condition;
- `benchmark.raw.json` with all exact responses and paired data;
- `benchmark-summary.md` with aggregate p50/p95, paired deltas, and acceptance gates.

The runner accepts only the explicit isolated hosts listed in
`SNAPBOT_BENCH_ALLOWED_HOSTS` by default. Do not use the production override
for sign-off.

### Fast three-question diagnostic

For the practical test → improve → retest loop, use the fixed random
three-question synthetic sample once per variant/cache condition. This is the
recommended quick verification path. It retains preview isolation, cache reset,
sessions, and timing collection, but completes in a few minutes rather than
consuming a full free-tier daily quota window:

```powershell
$env:SNAPBOT_BENCH_REPETITIONS = '1'
$env:SNAPBOT_BENCH_QUESTION_FILE = '.\scripts\evaluation-questions.3.random.synthetic.json'
$env:SNAPBOT_BENCH_OUTPUT_DIR = '.benchmark\results\quick-three-question'
node --env-file=.env.local --env-file=.env.benchmark .\scripts\benchmark-chat-architectures.mjs
```

This runs three identical prompts through legacy cold, legacy warm, candidate
cold, and candidate warm paths (12 replies total). Treat it as a directional
latency and regression check: with three samples, p95 is the single slowest
reply and is not a release-certification statistic. Make a targeted candidate
change only when its stage timings identify a candidate-controlled bottleneck,
then rerun this exact sample.

## 5. Acceptance criteria

The candidate passes only when all gates pass:

- cold-cache first visible text: p50 at most 2 seconds and p95 at most 3 seconds;
- warm-cache first visible text: p95 at most 1 second;
- cold-cache complete response: p95 at most 5 seconds;
- no candidate failures or `service_unavailable` responses;
- all response-kind/citation expectations pass;
- the expected warm cache hits are observed, not inferred from a label;
- legacy JSON remains compatible;
- candidate cold-cache first-visible p95 is at least 60% lower than the
  controlled legacy cold-cache first-visible p95;
- candidate cold complete p95 is no more than 110% of the controlled legacy p95.

Review the paired per-question deltas as the primary architecture comparison. A live-old versus preview-new comparison is an operational before/after result and combines architecture, region, model, database, and deployment differences; it must not be presented as causal proof.

## One-off endpoint evaluation

`scripts/evaluate-widget-stream.mjs` remains the small evaluator and now supports both transports. Set `SNAPBOT_EVAL_PROTOCOL=json` or `sse`, plus the existing `SNAPBOT_EVAL_URL`, `SNAPBOT_EVAL_ORG_ID`, and `SNAPBOT_EVAL_WIDGET_KEY`. Optional output variables are `SNAPBOT_EVAL_OUTPUT_DIR`, `SNAPBOT_EVAL_OUTPUT_JSON`, and `SNAPBOT_EVAL_OUTPUT_MARKDOWN`. Use `SNAPBOT_EVAL_BENCHMARK_TOKEN` only for isolated previews. When that preview has Vercel Deployment Protection, supply its ignored automation secret as `SNAPBOT_EVAL_VERCEL_PROTECTION_BYPASS`; it is sent only in the header and redacted from evaluator failures.
