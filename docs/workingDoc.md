# SnapBot — Complete Product Working Document

This document describes **how SnapBot works end-to-end**: every major feature that exists in the codebase today, why it exists, how pieces relate, and how to trace behavior from UI → API → libraries → database → dashboard.

For deployment checklists and pre-launch QA, see [PRODUCTION.md](./PRODUCTION.md).

---

## Table of Contents

1. [Product Overview](#1-product-overview)
2. [Authentication and Onboarding](#2-authentication-and-onboarding)
3. [Organization Dashboard Features](#3-organization-dashboard-features)
4. [Chat Engine (Orchestrator + RAG)](#4-chat-engine-orchestrator--rag)
5. [Embeddable Widget + Visitor Sessions](#5-embeddable-widget--visitor-sessions)
6. [Chat History (Conversations)](#6-chat-history-conversations)
7. [AI Qualification + Lead Scoring](#7-ai-qualification--lead-scoring)
8. [REST API v1 (Agency Plan)](#8-rest-api-v1-agency-plan)
9. [Platform Admin](#9-platform-admin)
10. [Billing and Usage Model](#10-billing-and-usage-model)
11. [Database Schema Summary](#11-database-schema-summary)
12. [Security and Access Control](#12-security-and-access-control)
13. [Email Flows](#13-email-flows)
14. [Environment Variables and Operations](#14-environment-variables-and-operations)
15. [Appendix: Route Index](#15-appendix-route-index)
16. [Cross-Feature Dependency Map](#16-cross-feature-dependency-map)

---

## 1. Product Overview

### What SnapBot Is

SnapBot is a **multi-tenant SaaS platform** that lets businesses create AI chatbots trained on their own website content. Each customer creates one or more **organizations** (chatbots), imports knowledge, generates FAQs, customizes an embeddable widget, and deploys AI chat on their site or via API.

Beyond Q&A, the live widget also:

- Identifies anonymous **visitors** and **sessions** (optional GeoIP)
- Persists **chat history** for the dashboard
- Runs **conversation orchestration** (skip RAG on lead replies / thanks)
- Collects **lead fields** into `visitor_profiles` via natural follow-ups
- Runs **async AI qualification** + **lead scoring** for Lead intelligence analytics

### Core Actors

| Actor | Description |
|-------|-------------|
| **Org member** | Authenticated user with access to one or more organizations (`owner`, `admin`, or `member`) |
| **Org owner** | Billing account holder; all org usage is charged to the owner's subscription |
| **Widget visitor** | Anonymous end-user on an external website using the embedded chat widget |
| **API consumer** | Agency-plan user calling REST endpoints with Bearer tokens |
| **Platform admin** | User with `platform_role = admin` in `profiles` |

### Tech Stack

| Layer | Technology |
|-------|------------|
| Frontend | Next.js App Router, React, Tailwind CSS, shadcn/ui |
| Auth & DB | Supabase (Auth, Postgres, RLS) |
| AI generation | Google Gemini (`gemini-3.5-flash-lite`, `gemini-3.6-flash`) |
| Embeddings / RAG | Gemini embeddings + pgvector (`match_document_chunks`) |
| Website crawl | Firecrawl API |
| Payments | Razorpay |
| Email | Resend |
| Widget | Vanilla JS at `/widget.js` (`public/widget.js`) |
| Background | Durable chat queue, Supabase Cron, and application cron routes |

### High-Level Architecture

```mermaid
flowchart TB
  subgraph clients [Clients]
    Landing[Landing]
    Dashboard[Dashboard UI]
    Widget[Embedded Widget]
    APIv1[REST API v1]
  end
  subgraph app [Next.js]
    Middleware[Auth Middleware]
    APIRoutes[API Routes]
    WidgetGuard[Widget origin and session guard]
    Prep[Atomic widget preparation and reservation]
    ChatEngine[lib/chat/answer.ts]
    Orch[Orchestrator classify/extract]
    RAG[lib/rag + Gemini]
    Queue[Durable post-processing]
    Qual[Qualification + Lead score]
    Billing[lib/billing]
  end
  subgraph data [Supabase]
    Pages[(imported_pages / chunks)]
    Visitors[(widget_visitors / sessions)]
    History[(chat_conversations / messages)]
    Leads[(visitor_profiles / turns / scores)]
  end
  Widget --> WidgetGuard --> APIRoutes
  Dashboard --> Middleware --> APIRoutes
  APIv1 --> APIRoutes
  APIRoutes --> Prep --> ChatEngine
  ChatEngine --> Orch
  Orch -->|need RAG| RAG
  Orch -->|skip RAG| ChatEngine
  RAG --> Pages
  ChatEngine --> Queue
  Queue --> History
  Queue --> Qual
  Qual --> Leads
  APIRoutes --> Visitors
  APIRoutes --> Billing
```

### Billing Scope Rule

**All billable actions for an organization are attributed to the org owner's user ID**, resolved via `getBillingUserForOrg(orgId)` in `lib/billing/usage.ts`.

### Feature Flags (defaults ON when unset)

| Variable | Controls |
|----------|----------|
| `ENABLE_CONVERSATION_ORCHESTRATOR` | Classify/extract before RAG; skip-RAG paths |
| `ENABLE_WIDGET_VISITOR_SESSIONS` | Visitor + session creation |
| `ENABLE_WIDGET_GEOIP` | GeoIP enrichment on session/visit |
| `ENABLE_CHAT_HISTORY` | Persist conversations/messages |
| `ENABLE_AI_QUALIFICATION` | Async qualification + in-chat follow-up blending |
| `ENABLE_LEAD_SCORE_WORKER` | Cron processing of `lead_score_jobs` |
| `BILLING_ENFORCEMENT` | Plan/credit checks (off only if `"false"`) |

---

## 2. Authentication and Onboarding

### Session Model

- Supabase Auth JWT in HTTP cookies (`@supabase/ssr`)
- Middleware: `lib/supabase/middleware.ts` refreshes session
- Server code: `createClient()` (`lib/supabase/server.ts`)
- Admin/cron/billing: `createAdminClient()` (service role, bypasses RLS)

### Protected Route Prefixes

Unauthenticated users are redirected to `/login?redirectTo=...` for paths including:

`/dashboard`, `/organizations`, `/knowledge`, `/billing`, `/settings`, `/onboarding`, `/admin`

### Auth Flows

#### 2.1 Email/Password Registration

| Step | Detail |
|------|--------|
| Page | `/register` — `app/(auth)/register/page.tsx` |
| Action | `registerAction` in `lib/actions/auth.ts` |
| Supabase | `auth.signUp` → `/auth/callback` |
| Post-signup | `createTrialSubscription(userId)` — status `trialing` |
| Redirect | `/login?registered=true` |

#### 2.2 Email/Password Login

| Step | Detail |
|------|--------|
| Page | `/login` |
| Action | `loginAction` |
| Redirect | `redirectTo` if valid, else `/dashboard` |

#### 2.3 OAuth (Google / GitHub)

| Step | Detail |
|------|--------|
| Component | `components/auth/oauth-buttons.tsx` |
| Callback | `app/auth/callback/route.ts` |
| Profile | Upserts `profiles`; creates trial if missing |

#### 2.4 Password Reset

`/forgot-password` → Supabase email → `/auth/callback?next=/reset-password` → `resetPasswordAction`

#### 2.5 Logout

`logoutAction` — signs out, redirects to `/`

#### 2.6 Suspended Account Guard

If `profiles.suspended_at` is set, protected routes (except `/billing`) redirect to `/billing?error=suspended`.

#### 2.7 BYOK Onboarding Redirect

BYOK plans without an active Gemini key in `user_api_keys` redirect to `/onboarding/api-keys` (exempt: `/onboarding/*`, `/billing`, `/settings/api-keys`).

#### 2.8 Platform Admin Gate

`/admin/*` requires `profiles.platform_role === "admin"`.

### Auth Flow Diagram

```mermaid
flowchart TD
  Start[User visits app] --> AuthCheck{Authenticated?}
  AuthCheck -->|No + protected| Login[/login]
  AuthCheck -->|Yes + protected| Suspended{suspended_at?}
  Suspended -->|Yes| BillingSuspend[/billing?error=suspended]
  Suspended -->|No| BYOK{BYOK without Gemini key?}
  BYOK -->|Yes| Onboarding[/onboarding/api-keys]
  BYOK -->|No| AdminRoute{/admin?}
  AdminRoute -->|admin| AdminPanel[Admin]
  AdminRoute -->|else| AppAccess[Dashboard]
```

### First Organization Creation

| Step | Detail |
|------|--------|
| Action | `createOrganizationAction` — `lib/actions/organization.ts` |
| Billing | `assertUsageAllowed(userId, "create_chatbot")` |
| DB | Service-role RPC `create_organization_for_user(...)` — atomically enforces plan limits, then creates the org, owner membership, and widget key |

---

## 3. Organization Dashboard Features

Each organization is a chatbot workspace under `/organizations/[orgId]/...`.

### Organization Roles

| Role | Permissions |
|------|-------------|
| **owner** | Full access; billing account |
| **admin** | Team, settings, knowledge |
| **member** | Knowledge, chat tester, widget view |

Team management requires **owner or admin**. Billing always uses the **owner's** subscription.

---

### 3.1 Organizations List and Settings

| Item | Detail |
|------|--------|
| List | `/organizations` |
| Org home | `/organizations/[orgId]` — overview + feature tiles |
| Settings | `/organizations/[orgId]/settings` — rename, regenerate widget key |
| Actions | `lib/actions/organization.ts` |
| Global knowledge | `/knowledge` — cross-org browser |

---

### 3.2 Knowledge Base and Website Import

#### Purpose

Crawl websites → store markdown pages → chunk + embed → power grounded chat answers with citations.

#### Dashboard Pages

| Page | Path |
|------|------|
| Knowledge | `/organizations/[orgId]/knowledge` |
| Page detail | `/organizations/[orgId]/knowledge/[pageId]` |
| Imports | `/organizations/[orgId]/imports` |

#### Website Import Flow

```mermaid
sequenceDiagram
  participant User
  participant API as POST /imports
  participant Job as import_jobs
  participant Worker as processImportJob
  participant FC as Firecrawl
  participant Pages as imported_pages
  participant RAG as indexImportJob
  participant Billing as recordUsageAndCredits

  User->>API: POST source URL
  API->>Job: insert pending
  API->>Worker: after(processImportJob)
  Worker->>FC: crawlWebsite
  FC-->>Worker: markdown pages
  Worker->>Pages: insert/replace
  Worker->>Billing: crawl credits
  Worker->>RAG: chunk + embed
  Worker->>Billing: index_pages credits
```

| Step | Implementation |
|------|----------------|
| Create job | `POST /api/organizations/[orgId]/imports` |
| Worker | `lib/imports/process-import.ts` |
| Chunk/embed | `lib/rag/index-content.ts`, `lib/gemini/embeddings.ts` |
| Search | `lib/rag/search.ts` → RPC `match_document_chunks` |

Manual re-index: `POST /api/organizations/[orgId]/rag/index`.

---

### 3.3 FAQ Management

| Item | Detail |
|------|--------|
| Pages | `/organizations/[orgId]/faqs`, `…/faqs/[setId]` |
| Actions | `lib/actions/faq.ts`, `lib/faqs/generate-faqs.ts` |
| Tables | `faq_sets`, `faqs` |

Flow: generate (billing `generate_faq`) → edit/reorder → publish → exposed on widget config as suggestion chips (instant answers, no RAG call).

---

### 3.4 Chat Tester (Dashboard Preview)

| Item | Detail |
|------|--------|
| Page | `/organizations/[orgId]/chat` |
| Component | `components/chat/org-chat-tester.tsx` |
| API | `POST /api/organizations/[orgId]/chat` |

Same UX as the live widget (theme, welcome, FAQ chips, citations, contact block). Optional `importJobId` scopes RAG. Uses the same `answerQuestion` engine (orchestrator + qualification when flags on). History source: `dashboard`.

---

### 3.5 Widget Customization

| Item | Detail |
|------|--------|
| Page | `/organizations/[orgId]/widget` |
| Table | `widget_settings` |
| APIs | `GET/PATCH …/widget/settings`, `POST …/widget/icon` |

Settings include title, theme, icon, `chat_model`, welcome message, white-label (`show_powered_by`, etc. on Agency).

Embed snippet:

```html
<script
  src="https://YOUR_APP_URL/widget.js"
  defer
  data-org-id="ORG_UUID"
  data-widget-key="WIDGET_KEY"
></script>
```

---

### 3.6 Team Management

| Item | Detail |
|------|--------|
| Page | `/organizations/[orgId]/team` |
| Actions | `lib/actions/team.ts` |

Invite → `organization_invites` + Resend email → `/invite/[token]` → `organization_members`. Enforced by `invite_member` usage limit.

---

### 3.7 Geo Analytics

| Item | Detail |
|------|--------|
| Page | `/organizations/[orgId]/analytics` |
| API | `GET /api/organizations/[orgId]/analytics/geo` |
| Lib | `lib/visitor-sessions/geo-analytics.ts` |
| UI | `components/analytics/geo-analytics-tables.tsx` |

**Purpose:** Show where widget traffic comes from (country/city aggregates from `widget_sessions` / `widget_visitors`).

**Depends on:** `ENABLE_WIDGET_VISITOR_SESSIONS` + `ENABLE_WIDGET_GEOIP` (and ideally `IPINFO_TOKEN`). Without sessions/geo, this page has little or no data.

---

### 3.8 Lead Intelligence (Qualification Analytics)

| Item | Detail |
|------|--------|
| Page | `/organizations/[orgId]/analytics/qualification` |
| Visitor detail | `…/analytics/qualification/[visitorId]` |
| Query | `getQualificationAnalytics` — `lib/qualification/queries.ts` |
| UI | `components/analytics/qualification-analytics.tsx` |

**Purpose:** Marketing/sales view of qualified visitors: scores, categories, intents, keywords, heatmap, and a **Leads inbox** (name, email, phone, score).

**How data is joined:**

1. `qualification_turns` — AI analysis per chat turn (intent, sentiment, buying stage, keywords…)
2. `lead_score_results` — canonical score + Cold/Warm/Hot category per visitor
3. `visitor_profiles` — saved contact fields (name, email, phone, company…)
4. `widget_visitors` — country / returning flags
5. `chat_messages` — activity heatmap

**Important UX note:** The Leads inbox only includes a visitor when a row exists in **`lead_score_results`** (joined with profile). Contacts saved only in `visitor_profiles` without a completed score job will **not** appear as leads. Score jobs are processed by cron `/api/cron/lead-scoring`.

Stat cards (Analyzed turns, Qualified visitors, Actionable leads, Demo/Pricing/Enterprise, Returning) are derived from turns + scores — they are **not** a raw unique-visitor counter. Unique visitors live primarily in `widget_visitors` / geo analytics.

---

### 3.9 Conversations (Chat History UI)

| Item | Detail |
|------|--------|
| Pages | `/organizations/[orgId]/conversations`, `…/conversations/[conversationId]` |
| Queries | `lib/chat-history/queries.ts` |
| Flag | `ENABLE_CHAT_HISTORY` |

Browse persisted Q&A threads linked to visitor/session when available.

---

### 3.10 Billing / Settings / Agency

| Area | Path |
|------|------|
| Billing | `/billing` — plan, usage, credit packs |
| Profile | `/settings/profile` |
| BYOK keys | `/settings/api-keys` |
| Agency tokens | `/settings/api-access` |
| BYOK onboarding | `/onboarding/api-keys` |

---

## 4. Chat Engine (Orchestrator + RAG)

All chat entry points converge on `answerQuestion()` in `lib/chat/answer.ts`.

When `ENABLE_CONVERSATION_ORCHESTRATOR` is on (default), that calls `orchestrateAnswer`. When off, `answerQuestionLegacy` (RAG-first) runs.

### Chat Entry Points

| Entry | Route | Auth | History source |
|-------|-------|------|----------------|
| Dashboard tester | `POST /api/organizations/[orgId]/chat` | Session + membership | `dashboard` |
| Widget | `POST /api/widget/chat/stream` (default), `POST /api/widget/chat` (JSON fallback) | approved `Origin`, widget key, and optional signed widget session | `widget` (signed visitor/session state only) |
| API v1 | `POST /api/v1/organizations/[orgId]/chat` | Bearer + Agency | `api` |

Shared dashboard/API handler: `handleOrgChat` in `lib/api/handlers/org-chat.ts`. The widget first uses the service-role preparation RPC, then calls the shared answer runtime with its prepared state and provider context.

### Why the Orchestrator Exists

Visitors often reply with phone numbers, emails, “thanks”, or short clarifications. Treating those as knowledge questions wastes RAG latency and produces bad answers. The orchestrator:

1. Uses the conversation state returned by secure request preparation (`visitor_profiles.pending_intent`, stage, language)
2. Extracts lead entities from the message (`lib/qualification/extract.ts`)
3. Classifies the turn (`lib/qualification/classify.ts`) — deterministic rules
4. **Skips RAG** for ack / lead-answer / thanks / clarification / general small-talk when appropriate
5. Runs RAG only when `needRag` is true
6. Composes a natural follow-up CTA when qualification is enabled (`composeQualificationAnswer`)
7. Produces one settlement state update and durable post-processing payload

### Orchestrated Chat Flow

```mermaid
flowchart TD
  Client[Widget request] --> Guard[Approved origin and signed-session guard]
  Guard --> Prep[prepare_widget_chat RPC]
  Prep --> Reserve[Verify widget, limit requests, reserve usage, load state/key/model]
  Reserve --> Extract[Extract and classify]
  Extract -->|skip RAG| Fast[Deterministic reply]
  Extract -->|need RAG| Cache{Revision-aware cache hit?}
  Cache -->|yes| Compose[Compose visitor-specific reply]
  Cache -->|no| RAG[Embed, vector search, Gemini stream]
  RAG --> Prefix[Parse control prefix and stream safe deltas]
  Fast --> Settle[complete_chat_request]
  Compose --> Settle
  Prefix --> Settle
  Settle --> Done[SSE done or compatible JSON reply]
  Settle --> Queue[Durable post-processing queue]
  Queue --> Worker[History, cache write, retrieval log, qualification]
```

### End-to-End Sequence (RAG path)

```mermaid
sequenceDiagram
  participant Client
  participant Route as Widget Route
  participant Prep as prepare_widget_chat
  participant Answer as answerQuestion / orchestrator
  participant RAG as retrieval + Gemini stream
  participant Settle as complete_chat_request
  participant Queue as durable post-processing

  Client->>Route: POST question (+ signed session when stateful)
  Route->>Prep: verify origin/widget, rate-limit, reserve, load runtime/state
  Prep-->>Route: prepared model, encrypted key, revision, state
  Route->>Answer: answerQuestion with prepared runtime
  Answer->>Answer: classify / extract
  alt need RAG
    Answer->>RAG: embed + retrieve + Gemini stream
    RAG-->>Client: safe SSE delta events
    RAG-->>Answer: complete answer + citations
  end
  Answer-->>Route: response + combined state + post-process payload
  Route->>Settle: commit one charge and merged state
  Settle-->>Route: completed exactly once
  Route-->>Client: SSE done (or JSON response)
  Route->>Queue: schedule immediate worker attempt
  Queue->>Queue: retry history/cache/retrieval/qualification durably
```

### Request Bodies

**Dashboard / API v1** (`chatRequestSchema`):

```json
{
  "question": "string (required)",
  "importJobId": "uuid (optional)",
  "limit": "number (optional)",
  "threshold": "number (optional)",
  "browserLocale": "string (optional)"
}
```

**Widget** (`widgetChatSchema`):

```json
{
  "question": "string (required)",
  "browserLocale": "string (optional)",
  "sessionId": "uuid (optional)",
  "visitorId": "uuid (optional)"
}
```

Stateful browser chat additionally sends `X-Widget-Session`, a short-lived
token issued by `POST /api/widget/session`. Requests without a token remain
compatible but are processed statelessly: supplied visitor/session IDs are not
trusted for profile or conversation persistence.

### Response Shape (`ChatResponse`)

```typescript
{
  answer: string;
  citations: Array<{
    index: number;
    pageTitle: string | null;
    pageUrl: string;
    chunkId: string; // opaque source token on the legacy JSON endpoint
    similarity: number;
  }>;
  available: boolean;
  language: "en" | "hi" | "hinglish";
  kind: "answer" | "no_answer" | "service_unavailable";
  contact?: { emails: string[]; phones: string[]; tollFree: string[] };
}
```

The streaming widget exposes the narrower public citation shape
`{ index, pageTitle, pageUrl }`; it never returns retrieval IDs or similarity
scores. URLs are restricted to safe public HTTP(S) destinations.

| Kind | When |
|------|------|
| `answer` | Knowledge answer (or orchestrator fast path text) |
| `no_answer` | No usable chunks / Gemini `canAnswer: false` — localized capture + optional contact |
| `service_unavailable` | Provider/key failure — alert email; generic message |

### Language Detection

`lib/chat/language.ts` — `en` | `hi` | `hinglish` from script/tokens + `browserLocale`. Localized strings for no-answer, ack, clarification, lead capture, service unavailable. Gemini and follow-up bridges use the same language.

### Contact Block Extraction

`lib/chat/contact-from-knowledge.ts` — regex contact info from KB contact/support pages; attached on `no_answer` when found.

### Provider Key Resolution

`lib/providers/resolver.ts`:

| Provider | BYOK | Managed |
|----------|------|---------|
| Gemini | User key in `user_api_keys` | Platform key in `provider_configs` |
| Firecrawl | Platform key | Platform key |

### RAG Retrieval + Answer Cache

1. PostgreSQL answer cache — `lib/chat/answer-cache.ts`
2. Embed query — `embedText`
3. `searchSimilarChunks` → `match_document_chunks`
4. `generateChatAnswer` (`lib/gemini/chat.ts`) — JSON `{ answer, canAnswer, citationIndices }`
5. **Citation shaping** — `dedupeCitationsByPageUrl` in `lib/chat/citations.ts` (dedupe by normalized `pageUrl`, then `chunkId`, cap **3**, reindex 1..n)
6. Widget also skips duplicate `pageUrl` when rendering Sources (defense in depth)

### Gemini Generation Tone

Prompt in `lib/gemini/chat.ts`: warm website-assistant tone; **2–6 short paragraphs / bullets** when useful; sources-only truth; same language as user; prefer unique source indices. No second LLM call for follow-up rewriting.

### Natural Follow-up Blending

`lib/qualification/follow-up.ts` (`composeQualificationAnswer`), gated by `ENABLE_AI_QUALIFICATION`:

- Does **not** append a `Quick question:` label
- Blends a short bridge + lead question into the same reply (`blendFollowUp`)
- Keeps field priority, stage throttle, and **`pending_intent`** (stores bare question text for next-turn lead detection)
- Contextual field picker (pricing → budget/team_size, demo → email/phone, etc.)
- `no_answer` path uses helpful lead-capture copy (`getLeadCaptureMessage`)

State columns (migration `025`): `pending_intent`, `conversation_language`, `conversation_stage`, `qualification_ignored_count` on `visitor_profiles`.

### Provider Error Alerts

`lib/providers/report-provider-error.ts` → Resend to `PROVIDER_ALERT_EMAIL`.

---

## 5. Embeddable Widget + Visitor Sessions

### Script Loading

`public/widget.js` served at `/widget.js` (auth middleware bypass).

1. Read `data-org-id` and `data-widget-key` from the script tag
2. `GET /api/widget/config`
3. Render launcher + panel
4. When sessions enabled: create/reuse visitor cookie → `POST /api/widget/session` and `/visit`
5. On send: `POST /api/widget/chat/stream` with question + `sessionId` / `visitorId`; fall back to the JSON endpoint only when streaming is unavailable

### Widget Runtime Flow

```mermaid
flowchart TD
  Load[widget.js] --> Config[GET /api/widget/config]
  Config --> Session[POST /api/widget/session]
  Session --> Visit[POST /api/widget/visit]
  Visit --> UI[Launcher + panel]
  UI --> FAQ[FAQ chips from published set]
  FAQ --> Chat[POST /api/widget/chat/stream]
  Chat --> Render[Answer + deduped Sources + contact]
```

### Config Endpoint

`GET /api/widget/config` — headers `X-Org-Id`, `X-Widget-Key`. Returns theme, welcome, published FAQ chips, branding. Verified via `verifyWidgetKey` / RPC. The current widget also appends its already-public organization UUID as `?widgetOrg=...`: CORS preflights cannot contain custom-header values, so this lets the API resolve the exact per-organization approved-origin policy before accepting the preflight. The widget key never appears in a URL. Each actual request independently verifies the key and origin again.

### Session + Visit Endpoints

| Route | Purpose |
|-------|---------|
| `POST /api/widget/session` | Upsert anonymous visitor + open session; return a 60-minute signed session token |
| `POST /api/widget/visit` | Record/refresh visit; may attach GeoIP |

| Lib | Role |
|-----|------|
| `lib/visitor-sessions/create-session.ts` | Create/upsert |
| `lib/visitor-sessions/parse-ua.ts` | User-agent parse |
| `lib/visitor-sessions/utm.ts` | UTM extraction |
| `lib/visitor-sessions/geoip/*` | IP → country/city (`IPINFO_TOKEN` or fallback) |

**Tables:** `widget_visitors`, `widget_sessions` (migrations `020`, geo `021`).

**Why:** Keys analytics, chat history uniqueness per session, and lead profiles (`visitor_id` is required for durable profiles and scores).

### Chat Endpoint

`POST /api/widget/chat/stream` — one service-role preparation RPC verifies the approved origin, widget key and key version, signed stateful session, layered limits, entitlement reservation, model/key resolution, knowledge revision, and conversation state. It then streams `delta`, `done`, or sanitized `error` SSE events from `answerQuestion`. Successful replies use one atomic completion RPC to commit usage and merged conversation state before `done`. `POST /api/widget/chat` retains the compatible JSON response as a fallback.

### Widget UI Behaviors

| Feature | Behavior |
|---------|----------|
| FAQ chips | Instant published FAQ answers (no API) |
| Citations | Source links; duplicate `pageUrl` skipped client-side |
| No answer | Contact block when present |
| Voice | Speak button when browser TTS supported |

### Security Note

Main app uses `X-Frame-Options: DENY`, but **excludes** `/widget.js` and `/api/widget/*` so the script loads cross-origin. The widget injects into the host page (not an iframe).

---

## 6. Chat History (Conversations)

### Purpose

Persist every Q&A for dashboard review and link messages to visitor/session for qualification joins.

### Flag

`ENABLE_CHAT_HISTORY` (default on).

### Flow

1. Chat preparation loads state once and response composition returns one merged state update.
2. `complete_chat_request` atomically commits the successful usage record and deterministic state, then places only the request ID on the durable post-processing queue.
3. The worker invokes `persist.ts` to upsert `chat_conversations` (unique per `session_id` when set) and insert question + answer `chat_messages`, with retries on failure.
4. History metadata may include retrieval chunks / citations / provisional enrichment; it is not sent in public widget responses.

### Tables

| Table | Purpose |
|-------|---------|
| `chat_conversations` | Thread per session/source |
| `chat_messages` | Question/answer rows + metadata |

Migration: `022_chat_history.sql`.

### Dashboard

`/organizations/[orgId]/conversations` and detail page. Sources: `widget` | `dashboard` | `api`.

### Relation to Leads

Qualification can attach `question_message_id` / `answer_message_id`. Conversation enrichment may surface lead score snapshots when results exist (`lib/chat-history/enrichment.ts`).

---

## 7. AI Qualification + Lead Scoring

This subsystem turns chats into **sales-usable lead intelligence**. Three tables people often confuse:

| Table | Purpose | Who writes | Who reads |
|-------|---------|------------|-----------|
| **`qualification_turns`** | Per-turn AI analysis (intent, sentiment, buying stage, keywords, demo/pricing flags, summary…) | Durable queue worker after chat (`runQualificationAnalysis` → `persistQualificationTurn`) | Lead intelligence charts + visitor detail |
| **`lead_score_jobs`** | Queue: “score this visitor” | Inserted when a turn is persisted (needs `visitor_id`) | **Cron worker only** — not shown on dashboard |
| **`lead_score_results`** | Canonical score + category per org+visitor | Lead-score worker | Leads inbox + filters + conversation enrichment |

Contact CRM fields live in **`visitor_profiles`** (name, email, phone, company, budget, timeline, `pending_intent`, stage…). Written by:

- Atomic deterministic merge during successful chat settlement
- Qualification persistence from the durable worker when analysis succeeds

### Async Qualification Flow

```mermaid
sequenceDiagram
  participant Chat as answerQuestion
  participant Queue as chat post-processing queue
  participant Worker as queued qualification worker
  participant Sync as settled profile state
  participant Gemini as generateQualificationAnalysis
  participant Turn as qualification_turns
  participant Profile as visitor_profiles
  participant Job as lead_score_jobs

  Chat->>Sync: atomically merge deterministic fields
  Chat->>Queue: enqueue request ID after settlement
  Queue->>Worker: claim qualification stage
  Worker->>Gemini: question + answer + recent turns
  Gemini-->>Worker: analysis JSON
  Worker->>Turn: insert turn
  Worker->>Profile: upsert analysis signals / completeness
  Worker->>Job: insert pending job if visitor_id
```

| File | Role |
|------|------|
| `lib/chat/postprocess-worker.ts` | Durable queue entry and qualification rate priority |
| `lib/qualification/gemini.ts` | Analysis LLM (`QUALIFICATION_MODEL`, context turns) |
| `lib/qualification/persist.ts` | Turn + profile + enqueue job |
| `lib/qualification/schema.ts` | Analysis shape |
| `lib/qualification/follow-up.ts` | In-chat blended CTAs + pending intent |
| `lib/qualification/conversation-state.ts` | Load/merge state |

Flags: `ENABLE_AI_QUALIFICATION`, `QUALIFICATION_MODEL` (default `gemini-3.5-flash-lite`), `QUALIFICATION_MAX_CONTEXT_TURNS` (default 4, max 8). Background qualification is rate-capped below interactive chat and retried through the durable queue.

### Lead Scoring Worker

| Item | Detail |
|------|--------|
| Cron | `GET/POST /api/cron/lead-scoring` every 10 min (`vercel.json`) |
| Auth | `Authorization: Bearer CRON_SECRET` |
| Flag | `ENABLE_LEAD_SCORE_WORKER` |
| Worker | `lib/qualification/lead-score-worker.ts` |
| Scorer | `lib/qualification/lead-score.ts` |

Flow: claim pending `lead_score_jobs` → load turns + profile + session signals → compute score/category/confidence → upsert `lead_score_results` (unique org+visitor via migration `024`) → mark job completed/failed.

**Without cron (or with worker disabled), Leads inbox stays empty even if profiles and turns exist.**

### What “Actionable lead” Means

In `lib/qualification/queries.ts`, actionable ≈ has email **or** phone **and** score ≥ 26 or category Warm/Hot/Very Hot.

### End-to-End Lead Path (Widget → Dashboard)

```
Visitor chats
  → session/visitor IDs
  → orchestrator may ask blended follow-up + set pending_intent
  → visitor replies with phone/email → extract into visitor_profiles
  → durable queue: qualification_turns row
  → lead_score_jobs pending
  → cron → lead_score_results
  → Lead intelligence Leads inbox (name/email/phone/score)
```

---

## 8. REST API v1 (Agency Plan)

### Authentication

```
Authorization: Bearer sbt_<token>
```

Resolved by `lib/api/programmatic-auth.ts`. Requires Agency plan feature `allow_api_access`, valid hashed token in `user_api_tokens`, and scopes.

### Scopes and Rate Limits

| Scope | Typical endpoints |
|-------|-------------------|
| `read` | Knowledge, imports |
| `chat` | Chat |

Env: `API_RATE_LIMIT_CHAT_PER_MIN`, `API_RATE_LIMIT_READ_PER_MIN`, org chat burst `API_RATE_LIMIT_ORG_CHAT_PER_MIN`.

### v1 Endpoints

| Method | Path | Scope |
|--------|------|-------|
| GET | `/api/v1/organizations/[orgId]/knowledge` | read |
| GET | `/api/v1/organizations/[orgId]/imports/[jobId]` | read |
| POST | `/api/v1/organizations/[orgId]/chat` | chat |

Chat uses the same `answerQuestion` engine (orchestrator/qualification when flags on).

Tokens managed at `/settings/api-access` (`lib/actions/api-tokens.ts`).

---

## 9. Platform Admin

Requires `platform_role = admin`.

### Admin Pages

| Path | Purpose |
|------|---------|
| `/admin` | Overview |
| `/admin/users` | Users / suspension |
| `/admin/subscriptions` | Subscriptions |
| `/admin/plans` | Plan definitions |
| `/admin/usage` | Usage |
| `/admin/settings` | `system_settings` |
| `/admin/provider-keys` | Platform Gemini / Firecrawl keys |

Platform provider keys are **database** `provider_configs` (encrypted), not env vars.

---

## 10. Billing and Usage Model

### Plan Slugs

From `lib/billing/constants.ts`: `free_trial`, `starter_managed`, `growth_managed`, `starter_byok`, `growth_byok`, `agency`.

Limits live on `plans` (`max_chatbots`, `max_websites`, `max_pages`, `max_messages`, `max_resyncs`, `max_faq_generations`, `max_team_members`, `credits_monthly`, feature flags).

### Credit Costs

| Action | Credits |
|--------|---------|
| Chat message | 0.1 |
| FAQ generation | 20 |
| Website crawl | 50 |
| Resync | 50 |
| Page indexed | 0.025 / page |

### Credit Packs

| Slug | Credits | Price |
|------|---------|-------|
| `pack_500` | 500 | ₹199 |
| `pack_2000` | 2000 | ₹499 |
| `pack_5000` | 5000 | ₹999 |

Via `POST /api/billing/credit-pack` → Razorpay → webhook.

### Usage Actions

`assertUsageAllowed` checks: `create_chatbot`, `create_website`, `crawl`, `resync`, `send_message`, `generate_faq`, `index_pages`, `invite_member`, plus maintenance, suspension, subscription validity, credits.

`BILLING_ENFORCEMENT=false` disables checks (dev only).

### Subscription Lifecycle

```mermaid
stateDiagram-v2
  [*] --> trialing: signup
  trialing --> expired: trial ends
  trialing --> active: purchase
  active --> past_due: missed renew
  past_due --> expired: grace ends
  active --> cancelled: cancel
  cancelled --> expired: expires_at
  expired --> active: renew
```

### Checkout and Webhooks

- Subscribe: `POST /api/billing/subscribe`
- Webhook: `POST /api/webhooks/razorpay` (HMAC `RAZORPAY_WEBHOOK_SECRET`)
- Daily cron: `/api/cron/billing` at `30 0 * * *` — trial/paid/grace expiry, credit reset, rate-limit cleanup (`lib/billing/cron.ts`)

---

## 11. Database Schema Summary

RLS scopes org data to members; service role used for widget/cron/admin writes as designed.

### Identity and Orgs

| Table | Purpose |
|-------|---------|
| `profiles` | User profile, `platform_role`, `suspended_at`, Razorpay customer |
| `organizations` | Workspace; `slug`, `widget_key` |
| `organization_members` | Roles |
| `organization_invites` | Pending invites |

### Knowledge and RAG

| Table | Purpose |
|-------|---------|
| `import_jobs` | Crawl jobs |
| `imported_pages` | Markdown pages |
| `document_chunks` | Chunks + embeddings |
| `faq_sets` / `faqs` | FAQ collections |

### Widget + Visitors

| Table | Purpose |
|-------|---------|
| `widget_settings` | Theme, model, welcome, white-label |
| `widget_visitors` | Anonymous visitor identity + geo |
| `widget_sessions` | Per-open session + UTM/UA/geo |

### Chat History

| Table | Purpose |
|-------|---------|
| `chat_conversations` | Threads |
| `chat_messages` | Q/A + metadata |

### Qualification and Leads

| Table | Purpose |
|-------|---------|
| `qualification_turns` | Per-turn AI analysis |
| `visitor_profiles` | Lead CRM + `pending_intent` / stage / language |
| `lead_score_jobs` | Async scoring queue |
| `lead_score_results` | Latest score per org+visitor |

### Billing / API / Platform

| Table | Purpose |
|-------|---------|
| `plans`, `subscriptions`, `usage_tracking`, `credit_transactions`, `invoices`, `payments`, `webhook_events` | Billing |
| `user_api_keys`, `user_api_tokens`, `provider_configs`, `api_rate_limit_buckets` | Keys, tokens, limits |
| `system_settings` | Admin KV |

### Key RPCs

| RPC | Purpose |
|-----|---------|
| `create_organization` | Org + owner + widget key |
| `verify_widget_key` | Widget auth |
| `match_document_chunks` | Vector search |
| `get_widget_public_config` | Public widget config |
| `increment_rate_limit_bucket` | Rate limits |
| `is_platform_admin` | Admin check |

### Migrations (apply in order in Supabase)

Core through billing (`001`–`012`), agency/widget (`013`–`019`), then:

| File | Adds |
|------|------|
| `020_widget_visitor_sessions.sql` | Visitors + sessions |
| `021_widget_visitor_geo.sql` | Geo columns |
| `022_chat_history.sql` | Conversations + messages |
| `023_ai_qualification.sql` | Turns, profiles, score jobs/results |
| `024_lead_score_results_unique.sql` | Unique org+visitor score |
| `025_lead_conversation_state.sql` | Pending intent / stage columns |

Also see [PRODUCTION.md](./PRODUCTION.md) for launch checklist.

---

## 12. Security and Access Control

### Row Level Security

Org-scoped tables: users see only orgs they belong to. Widget/cron/billing use service role carefully.

### Encryption

| Data | Method |
|------|--------|
| Platform / BYOK keys | AES via `ENCRYPTION_SECRET` |
| API tokens | SHA-256 hash; plaintext shown once |

### Widget Auth

Org ID + widget key pair; regenerating key invalidates old embeds.

### Cron Protection

`/api/cron/billing` and `/api/cron/lead-scoring` require `Authorization: Bearer CRON_SECRET`.

### HTTP Security Headers

Applied in `next.config.ts` except `/widget.js` and `/api/widget/*`.

---

## 13. Email Flows

| Trigger | Recipient | Env |
|---------|-----------|-----|
| Team invite | Invitee | `RESEND_API_KEY`, `EMAIL_FROM` |
| Provider error alert | `PROVIDER_ALERT_EMAIL` | `RESEND_API_KEY` |
| Support fallback | UI | Admin setting or `SUPPORT_EMAIL` |

Unset `RESEND_API_KEY` → emails skipped with console warning (dev).

---

## 14. Environment Variables and Operations

### Required

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_APP_URL` | Embeds, OAuth, invites |
| `NEXT_PUBLIC_SUPABASE_URL` / `ANON_KEY` | Supabase client |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin client |
| `ENCRYPTION_SECRET` | Key encryption |
| `RAZORPAY_*` | Payments + webhook |
| `CRON_SECRET` | Billing + lead-scoring crons |
| `RESEND_API_KEY` / `EMAIL_FROM` | Email (optional in dev) |

Platform Gemini/Firecrawl keys: **Admin → Provider Keys** (`provider_configs`).

### Feature / Optional Flags

| Variable | Default behavior |
|----------|------------------|
| `ENABLE_WIDGET_VISITOR_SESSIONS` | on |
| `ENABLE_WIDGET_GEOIP` | on |
| `ENABLE_CHAT_HISTORY` | on |
| `ENABLE_AI_QUALIFICATION` | on |
| `ENABLE_LEAD_SCORE_WORKER` | on |
| `ENABLE_CONVERSATION_ORCHESTRATOR` | on |
| `QUALIFICATION_MODEL` | `gemini-3.5-flash-lite` |
| `QUALIFICATION_MAX_CONTEXT_TURNS` | `4` |
| `IPINFO_TOKEN` | GeoIP quality |
| `BILLING_ENFORCEMENT` | on unless `"false"` |
| `API_RATE_LIMIT_*` | Chat/read/org bursts |
| `NGROK_DEV_ORIGIN` | Dev CORS/tunnel |
| `PROVIDER_ALERT_EMAIL` | Ops alerts |

### Cron Schedule (`vercel.json`)

| Path | Schedule | Work |
|------|----------|------|
| `/api/cron/billing` | `30 0 * * *` | Subscriptions, credits, rate-limit cleanup |
| `/api/cron/lead-scoring` | `*/10 * * * *` | Process `lead_score_jobs` → `lead_score_results` |

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/billing
curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/lead-scoring
```

### Known Development Notes

- Apply Supabase migrations through `025` for full lead/conversation features
- Razorpay webhook: `https://YOUR_APP/api/webhooks/razorpay`
- Local lead inbox needs: chats with `visitor_id`, qualification turns, and lead-score cron (or manual hit)
- Widget must send `data-org-id` + `data-widget-key`

---

## 15. Appendix: Route Index

### Public Pages

| Path | Description |
|------|-------------|
| `/` | Marketing + pricing |
| `/login`, `/register`, `/forgot-password`, `/reset-password` | Auth |
| `/invite/[token]` | Accept invite |
| `/auth/callback` | OAuth / magic link |
| `/privacy`, `/terms` | Legal |

### Dashboard Pages

| Path | Description |
|------|-------------|
| `/dashboard` | Home |
| `/organizations`, `/organizations/[orgId]` | Orgs + hub |
| `…/settings`, `…/team` | Org settings / members |
| `…/knowledge`, `…/knowledge/[pageId]` | Knowledge |
| `…/imports` | Crawl jobs |
| `…/faqs`, `…/faqs/[setId]` | FAQs |
| `…/chat` | Chat tester |
| `…/widget` | Embed customization |
| `…/analytics` | Geo analytics |
| `…/analytics/qualification` | Lead intelligence |
| `…/analytics/qualification/[visitorId]` | Visitor lead detail |
| `…/conversations`, `…/conversations/[conversationId]` | Chat history |
| `/billing` | Subscription |
| `/settings/profile`, `/settings/api-keys`, `/settings/api-access` | Account |
| `/onboarding/api-keys` | BYOK setup |
| `/admin/*` | Platform admin |

### Organization APIs (Session)

| Method | Path | Purpose |
|--------|------|---------|
| POST | `/api/organizations/[orgId]/chat` | Chat tester |
| GET/POST | `…/imports` | List/create imports |
| GET | `…/imports/[jobId]` | Job detail |
| POST | `…/imports/[jobId]/resync` | Re-crawl |
| GET/PATCH/DELETE | `…/knowledge…` | Knowledge CRUD |
| POST | `…/rag/index`, `…/rag/search` | Index / debug search |
| POST | `…/faqs/generate`, publish, FAQ CRUD/reorder | FAQs |
| GET/PATCH | `…/widget/settings` | Widget settings |
| POST | `…/widget/icon` | Icon upload |
| GET | `…/analytics/geo` | Geo aggregates |
| GET | `…/analytics/qualification` | Lead analytics JSON |
| GET | `…/analytics/qualification/[visitorId]` | Visitor detail JSON |

### Widget APIs (Public + CORS)

| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/widget/config` | Public config |
| POST | `/api/widget/session` | Visitor/session |
| POST | `/api/widget/visit` | Visit + geo |
| POST | `/api/widget/chat` | Chat |
| POST | `/api/widget/chat/stream` | Streaming chat (default) |
| OPTIONS | Above | CORS preflight |

### API v1 / Billing / Cron

| Method | Path | Purpose |
|--------|------|---------|
| GET/POST | `/api/v1/organizations/[orgId]/{knowledge,imports,chat}` | Agency API |
| POST | `/api/billing/subscribe`, `/credit-pack` | Checkout |
| POST | `/api/webhooks/razorpay` | Payments |
| GET/POST | `/api/cron/billing` | Daily billing |
| GET/POST | `/api/cron/lead-scoring` | Lead scores |
| POST | `/api/contact` | Marketing contact |

### Static

| Path | Purpose |
|------|---------|
| `/widget.js` | Embed script |

---

## 16. Cross-Feature Dependency Map

### Typical Customer Journey

```mermaid
flowchart TD
  A[Register] --> B[Trial]
  B --> C[Create org]
  C --> D[Import + index site]
  D --> E[Generate/publish FAQs]
  E --> F[Customize widget]
  F --> G[Test in chat tester]
  G --> H[Embed on site]
  H --> I[Visitors chat]
  I --> J[Sessions + history]
  J --> K[Qualification turns + profiles]
  K --> L[Cron lead scores]
  L --> M[Lead intelligence + conversations]
```

### Widget Happy Path (Technical)

```
widget.js
  → config / session(+geo) / visit(+geo)
  → chat → billing → answerQuestion
       → orchestrator (classify / extract / state)
       → optional RAG (cache → embed → match → Gemini)
       → citation dedupe by pageUrl
       → compose blended follow-up (pending_intent)
       → after: chat_history + qualification_turn + profile + lead_score_job
  → cron: lead_score_results
  → dashboard: conversations / geo analytics / qualification
```

### If Leads Inbox Is Empty — Checklist

1. `ENABLE_AI_QUALIFICATION` not `false`
2. Default inbox only shows **`chat_conversations.source = 'widget'`** contacts (dashboard/API tests excluded unless `includeTests=1`)
3. Profile has email **or** phone
4. Apply migrations `026`–`028` (LeadMaster)
5. Pending scores need `/api/cron/lead-scoring` + `CRON_SECRET` (badge shows “Scoring pending”, not hidden)
6. Date filters on Lead intelligence page not excluding data

---

## 17. LeadMaster upgrade (Phases 1–5+)

| Area | What shipped |
|------|----------------|
| Leads inbox | Dedicated `getLeadsInbox`; LEFT JOIN scores; widget-source default; Scoring pending / Not trackable badges |
| Retrieval logs | `chunk_retrieval_logs` via durable post-processing |
| Answer cache | Postgres `chat_answer_cache`, 20m TTL, scope+language fingerprint, pre-compose only; prune in billing cron; invalidate on reindex (Phase 5+) |
| Phone | `phone_e164` via libphonenumber-js |
| Nav | `ENABLE_ORG_GROUPED_NAV` → `OrgDashboardShell` |
| Visitors / Insights / KB | `/visitors`, `/analytics/insights`, `/analytics/knowledge` |
| File KB | Upload PDF/DOCX/TXT; replace-by-`source_key` index-then-delete |
| Lead status + WhatsApp | Manual pipeline + `wa.me` button |
| Telegram | Shared bot, claim-then-send, single-use connect token; worker + fast-path |
| Rollups / GeoIP | Nightly crons; Postgres `geoip_cache` |
| Streaming | `POST …/chat/stream` SSE + tester toggle |

### 17.1 Development latency baseline (synthetic preview, 2026-08-13)

Synthetic preview testing with three indexed pages and `gemini-3.5-flash-lite` measured:

| Path | First text | Complete |
|------|------------|----------|
| Uncached knowledge (real visitor session, 4-turn diagnostic) | p50 1.83s / p95 1.89s | p95 2.00s |
| Warm PostgreSQL answer cache | p95 0.51s | p95 0.51s |
| Deterministic no-RAG acknowledgement after state consolidation | 0.22s | 0.22s |

Typical uncached server budget: preparation 0.10–0.28s, cache lookup 0.08–0.20s, Gemini query embedding 0.48–0.82s, vector search 0.08–0.20s, and Gemini answer generation roughly 0.7–1.25s. Conversation state is returned by `prepare_widget_chat`, avoiding a second database round trip.

The development Gemini key is currently free-tier limited to 15 generation requests per minute. A knowledge reply consumes one generation and deferred AI qualification consumes another, so an unpaced 30-turn run can hit provider `429` responses even though individual latency is within target. Provider failures are not charged; successful replies remain idempotently charged once by request ID. Raise the Gemini project quota or pace load tests below the combined reply + qualification limit before preview sign-off.

Migrations: `026_leadmaster_phase1.sql`, `026b_…_concurrently.sql` (ops), `027_leadmaster_phase3.sql`, `028_leadmaster_phase4.sql`.

---

*Document reflects SnapBot functionality as implemented in the codebase (including LeadMaster Phases 1–5+). For deployment procedures, see [PRODUCTION.md](./PRODUCTION.md).*
