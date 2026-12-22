# Changelog

Versions follow [Semantic Versioning](https://semver.org).

## 2.1.0 - Unreleased

### Added

- OpenAI as an AI provider for chat, search, FAQ generation and lead analysis.
  One AI provider is active at a time; re-index projects after switching.
- The model list is read live from the provider, with retirement dates where
  OpenAI announces them. Saving a key picks a suitable default model.

## 2.0.0 - 2026-12-22

SnapBot is now a self-hosted tool for one team, without plans or billing.

### Before you upgrade

- Back up your database. `20261028180000_drop_billing_and_membership.sql`
  permanently deletes the plan, subscription, payment, invoice, usage, credit,
  organization membership, invite, user API key and API token tables.
- Access now depends on the `staff` table, which starts empty. Add the first
  admin as described in the [deployment guide](docs/PRODUCTION.md).

### Removed

- Plans, credits, Razorpay billing and per-user (BYOK) keys.
- Public registration, organization invites and OAuth sign-in.
- The `/api/v1` REST API and its tokens.
- The landing, privacy and terms pages.

### Added

- Invite-only team access with admin and developer roles.
- Assistant settings: persona, reply length, languages, contacts and wording.
- AI spend tracking per project, with manual and monthly cycles.
- An analytics switch per project, off by default.
- Widget dark mode, live preview, opening animations and install checks.
- Gemini through a Vertex AI service account.
- Email alerts to admins about provider failures and platform changes.
- An MIT license, contributing guide and security policy.

### Changed

- A single sidebar dashboard; organizations are called projects.
- Next.js 16.4.
