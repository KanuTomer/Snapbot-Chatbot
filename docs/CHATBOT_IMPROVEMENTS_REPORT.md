# SnapBot chatbot improvements report

## Outcome

The optimized chatbot is materially faster than the original archive when both
run as private Mumbai (`ap-south-1`) / Vercel Mumbai (`bom1`) previews with the
same synthetic knowledge and Gemini 3.5 Flash Lite configuration.

The latest three-question diagnostic produced the following first-visible-text
latency:

| Path | Original archive | Optimized chatbot | Improvement |
|---|---:|---:|---:|
| Uncached, typical reply | 3.25 s | 1.62 s | about 50% faster |
| Uncached, p95 sample | 3.48 s | 1.89 s | about 46% faster |
| Cached, p95 sample | 2.17 s | 0.34 s | about 84% faster |

All 12 comparison replies succeeded. The optimized path had no unavailable
responses, and its six durable requests were verified to have exactly one
reservation, usage record, and charge each.

The historical live bot took roughly 9.7–9.8 seconds before text appeared.
Comparing that to the new 1.89-second result suggests an approximately 80%
reduction, but it is not a controlled claim because the old live deployment
used different infrastructure and runtime conditions.

## What changed

### 1. One prepared, atomic request instead of serial database work

The previous widget path performed widget verification, rate limiting, billing,
model lookup, provider-key lookup, and state loading as separate operations.
The optimized path consolidates those checks into a service-role-only
preparation/reservation RPC. It also reserves the usage entitlement before a
Gemini call, then atomically commits the usage and state only after success.

This removes several network round trips from the interactive path and prevents
concurrent requests from bypassing message or credit limits.

### 2. Streaming responses and visible-first rendering

The widget now uses an SSE chat endpoint. Gemini output is parsed behind a
small control prefix for answer status and citations, then safe answer text is
shown progressively. The former JSON endpoint remains available for backward
compatibility.

### 3. Revision-aware answer cache

Exact-answer cache entries are isolated per organization, language, retrieval
scope, and knowledge revision. A verified warm cache path avoids embedding,
vector search, and Gemini generation; this is the reason cached replies now
return in a few hundred milliseconds.

### 4. Work moved out of the visible response path

Conversation history, qualification, retrieval logging, cache writes, and
usage-adjacent post-processing are persisted through a durable queue after the
answer is visible. A Mumbai Supabase Cron job recovers queued work every minute
with bounded retries and lower priority for qualification calls.

### 5. Hosted security hardening

Public widget requests now enforce organization-approved origins, a signed
short-lived widget session, layered request limits, reservation-based billing,
sanitized errors/citations, and server-only provider keys. Private knowledge
uploads and organization/profile privilege-escalation paths were locked down.

## Main implementation files

| Area | Files |
|---|---|
| Widget endpoints and SSE | `app/api/widget/chat/stream/route.ts`, `app/api/widget/chat/route.ts`, `public/widget.js` |
| Chat runtime and timing | `lib/chat/runtime-context.ts`, `lib/chat/answer.ts`, `lib/chat/request-perf.ts`, `lib/gemini/chat-stream.ts` |
| Cache and durable work | `lib/chat/answer-cache.ts`, `lib/chat/postprocess.ts`, `lib/chat/postprocess-worker.ts` |
| Widget security | `lib/api/widget-chat-security.ts`, `lib/api/widget-session-token.ts`, `lib/api/widget-origin.ts`, `lib/api/widget-cors-policy.ts`, `lib/api/cors.ts`, `middleware.ts` |
| Database security and pipeline | `supabase/migrations/20260813131223_secure_hosted_chat_pipeline.sql`, `supabase/migrations/20260813142305_configure_chat_postprocess_cron.sql`, `supabase/migrations/20260813153500_protect_cron_and_bound_recovery.sql`, `supabase/migrations/20260815100000_defer_qualification_postprocess.sql` |
| Benchmarking and settlement checks | `scripts/benchmark-chat-architectures.mjs`, `scripts/evaluate-widget-stream.mjs`, `scripts/verify-benchmark-settlement.mjs`, `scripts/verify-secure-chat-integration.mjs` |

## Validation completed

- Unit test suite: 152 tests passed before the documentation-only final update.
- Type checking, linting, production build, database lint, and production
  dependency audit passed.
- Mumbai integration verification passed its authorization, one-credit
  concurrency, durable queue, provider-failure, storage, and privilege tests.
- The replacement Gemini key was validated with both embedding and
  `gemini-3.5-flash-lite` chat calls before being encrypted and activated.

## Scope note

The three-question diagnostic is intentionally a fast decision benchmark. It
demonstrates the latency improvement but is not a statistical release
certification: with only three samples, p95 is the slowest individual reply.
The original 60% cold-p95 release gate was not claimed; the controlled sample
measured 46% at p95. Production, the original Seoul Supabase project, and live
SnapBot hosting were not changed.
