# SnapBot

SnapBot is an open-source, self-hosted website chatbot. It imports your website
and files, answers visitors' questions from that content with citations, and
runs on any site through one script tag. It is built with Next.js and
Supabase, and works with OpenAI or Google Gemini.

One installation is a workspace for one team. The team can run any number of
projects, each with its own knowledge, chatbot and widget. There are no plans,
billing or public sign-up: you bring your own keys and invite who you want.

## Features

- **Widget:** streamed answers with citations, custom colours, dark mode, FAQ
  chips, voice input, and an optional "powered by" footer.
- **Knowledge:** website crawls, file uploads, semantic search and FAQ
  generation.
- **Assistant settings:** persona, reply length, languages, contact details and
  reply wording, with workspace defaults and per-project overrides.
- **Analytics (off by default, per project):** conversation history, visitor
  insights, and AI lead qualification and scoring.
- **Choice of AI provider:** OpenAI or Gemini, with the model list read live from
  the provider.
- **AI spend tracking:** cost per project, with manual or monthly cycles.
- **Security:** approved widget origins, short-lived signed visitor sessions,
  layered rate limits, row-level security, and provider keys encrypted at rest.
- **Team:** invite-only access with admin and developer roles.

## Quick start

You need Node.js 22, npm, a [Supabase](https://supabase.com) project, and an
OpenAI or Gemini API key (a Vertex AI service account also works). Website imports also need a
[Firecrawl](https://www.firecrawl.dev) key.

```bash
npm install
cp .env.example .env.local   # PowerShell: Copy-Item .env.example .env.local
npx supabase login
npx supabase link --project-ref YOUR_PROJECT_REF
npx supabase db push --dry-run
npx supabase db push
```

In `.env.local`, set your Supabase URL, publishable key and secret key, plus
strong random values for `ENCRYPTION_SECRET` and `CRON_SECRET`.

Next, [create the first admin](docs/PRODUCTION.md#2-create-the-first-admin).
Nobody can use the dashboard until you do. Then start the app:

```bash
npm run dev
```

Sign in at <http://localhost:3000>, add your OpenAI or Gemini key, and a
Firecrawl key, under **Admin → AI and keys**, and create a project.

The [deployment guide](docs/PRODUCTION.md) covers hosting, widget origins and
the background worker.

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

- Dates, daily totals and monthly spend cycles use Indian Standard Time.
- Reply languages are tuned for English, Hindi and Hinglish.
- `vercel.json` runs functions in Mumbai (`bom1`). Change it to a region near
  your database.

## Contributing and security

See [CONTRIBUTING.md](CONTRIBUTING.md). Report vulnerabilities privately, as
described in [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
