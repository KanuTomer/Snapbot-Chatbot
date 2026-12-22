# SnapBot

[![CI](https://github.com/KanuTomer/Snapbot-Chatbot/actions/workflows/ci.yml/badge.svg)](https://github.com/KanuTomer/Snapbot-Chatbot/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

SnapBot is an open-source, self-hosted AI chatbot for your website. It learns
from your pages and files, answers visitors' questions from that content, and
runs on any site through one script tag. It is built with Next.js and Supabase,
and works with OpenAI or Google Gemini.

One installation is a workspace for one team, with any number of projects. Each
project has its own knowledge, chatbot and widget. There are no plans, billing
or public sign-up: you bring your own keys and invite the people you want.

## How it works

1. **Add knowledge.** Import a website, or upload PDF, DOCX or TXT files.
2. **Test it.** Ask questions in the dashboard and adjust how it replies.
3. **Install it.** Approve your website's address and paste in the script tag.

If your content doesn't answer a question, SnapBot says so and points the
visitor to your team instead of guessing.

## Features

- **Widget:** streamed answers with links to source pages, custom colours, dark
  mode, FAQ chips, voice input, and an optional "powered by" footer.
- **Knowledge:** website imports, file uploads, semantic search and FAQ
  generation.
- **Conversations:** follow-up questions, and replies in English, Hindi and
  Hinglish.
- **Assistant settings:** persona, reply length, languages, contact details and
  reply wording, with workspace defaults and per-project overrides.
- **Analytics (off by default, per project):** conversation history, visitor
  insights, and AI lead qualification and scoring.
- **AI spend tracking:** cost per project, with manual or monthly cycles.
- **Security:** approved widget origins, short-lived signed visitor sessions,
  layered rate limits, row-level security, and provider keys encrypted at rest.
- **Team:** invite-only access with admin and developer roles.

## AI providers

| Provider | Key | Default chat model |
|---|---|---|
| OpenAI | API key | Newest low-cost model, chosen when you save the key |
| Google Gemini | API key or Vertex AI service account | `gemini-3.1-flash-lite` |

One provider is active at a time. The model list is read live from the provider,
so new models appear without an update. If you switch provider, re-index every
project that already has knowledge.

## Quick start

You need:

- Node.js 22 and npm
- a [Supabase](https://supabase.com) project
- an OpenAI or Gemini key
- a [Firecrawl](https://www.firecrawl.dev) key, only for website imports

**1. Install and set up the database**

```bash
git clone https://github.com/KanuTomer/Snapbot-Chatbot.git
cd Snapbot-Chatbot
npm install
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
```

**2. Add your settings**

```bash
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
```

In `.env.local`, set your Supabase URL, publishable key and secret key, plus
strong random values for `ENCRYPTION_SECRET` and `CRON_SECRET`.

**3. Turn off public sign-up and create the first admin**

In Supabase, turn off **Allow new users to sign up**, then follow
[Create the first admin](docs/PRODUCTION.md#2-create-the-first-admin). Nobody
can use the dashboard until you do.

**4. Start the app**

```bash
npm run dev
```

Sign in at <http://localhost:3000>, add your keys under **Admin → AI and keys**,
and create a project.

To put it online, follow the [deployment guide](docs/PRODUCTION.md). It covers
hosting, approved websites and the background worker.

> **Upgrading from 1.x:** version 2.0.0 permanently deletes the billing, plan,
> membership and API-token tables. Back up first and read the
> [changelog](CHANGELOG.md).

## Development

```bash
npm test
npm run typecheck
npm run lint
npm run build
```

`npx supabase start` runs a local stack with synthetic sample data (needs
Docker). `npm run eval:chat` runs live conversation checks against Gemini; see
`evals/chat`.

## Known limitations

- The migrations expect Supabase to give its API roles access to new tables
  automatically. Where that is off, which includes the local stack, the app
  can't read its tables until you grant access yourself.
- Prices for new models aren't added automatically. Unpriced models work, but
  their spend shows as $0.
- Dates, daily totals and monthly spend cycles use Indian Standard Time.
- `vercel.json` runs functions in Mumbai (`bom1`). Change it to a region near
  your database.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities privately, as
described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
