# SnapBot Production Checklist

For a complete product reference covering every feature, flow, and API route, see [workingDoc.md](./workingDoc.md).

## Required environment variables

| Variable | Purpose |
|----------|---------|
| `NEXT_PUBLIC_APP_URL` | Public app URL (embed script, OAuth redirects, API docs) |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | Admin client (billing, API tokens, rate limits) |
| `ENCRYPTION_SECRET` | Encrypt platform provider keys and BYOK keys at rest |
| `RAZORPAY_KEY_ID` | Payment checkout |
| `RAZORPAY_KEY_SECRET` | Payment API |
| `RAZORPAY_WEBHOOK_SECRET` | Webhook signature verification |
| `CRON_SECRET` | Protects `/api/cron/billing` |
| `RESEND_API_KEY` | Team invite emails and provider error alerts (optional; dev logs if unset) |
| `EMAIL_FROM` | Sender for invite emails |
| `SUPPORT_EMAIL` | Fallback if admin support email not set |

### Platform provider keys (database, not env)

Configure active **Gemini** and **Firecrawl** keys in **Admin → Provider Keys** (`/admin/provider-keys`). Managed-plan AI and all website crawls use these encrypted DB keys. BYOK users supply their own Gemini key in Settings → API Keys.

### Optional

| Variable | Default | Purpose |
|----------|---------|---------|
| `RAZORPAY_SUBSCRIPTION_CHECKOUT` | `false` | Use Razorpay subscriptions (requires recurring enabled on merchant) |
| `BILLING_ENFORCEMENT` | enabled | Set `false` to disable usage limits (dev only) |
| `API_RATE_LIMIT_CHAT_PER_MIN` | `20` | Chat burst limit per token |
| `API_RATE_LIMIT_READ_PER_MIN` | `60` | Read burst limit per token |
| `API_RATE_LIMIT_ORG_CHAT_PER_MIN` | `40` | Org-wide chat burst limit |
| `PROVIDER_ALERT_EMAIL` | `anshdubey3443@gmail.com` | Recipient for Gemini/Firecrawl error alerts |

## Database migrations

Apply in Supabase SQL editor (in order):

1. `013_agency_white_label.sql`
2. `014_agency_api_tokens.sql`
3. `015_agency_plan_seed.sql`
4. `016_widget_customization.sql`
5. `017_api_rate_limits.sql`
6. `018_widget_launcher_hint.sql` (in `supabase/migrations/`)
7. `019_user_api_keys_chat_model.sql` — BYOK preferred chat model on `user_api_keys`

## Pre-launch QA checklist

- [ ] Register new account → trial subscription created with admin trial days
- [ ] Import website → pages indexed → RAG search works
- [ ] Generate FAQs → publish → widget shows FAQ chips
- [ ] Widget embed chat works on external page
- [ ] Razorpay plan purchase (order checkout) → webhook → active subscription
- [ ] Billing page shows **Renew plan** for order-based subscriptions
- [ ] Credit pack purchase adds credits
- [ ] BYOK plan redirects to API key onboarding without key
- [ ] Agency plan: create API token → curl chat/knowledge/import endpoints
- [ ] Rate limit: 21+ chat requests in 1 minute → 429 response
- [ ] White-label footer appears on widget (agency plan)
- [ ] Team invite email sends (with Resend configured)
- [ ] Billing cron: `curl -H "Authorization: Bearer $CRON_SECRET" https://YOUR_APP/api/cron/billing`
- [ ] Admin settings: trial days, default model, support email affect runtime
- [ ] Admin → Provider Keys: active Gemini and Firecrawl keys configured
- [ ] Chat no-answer shows friendly message with contact block (or generic fallback)
- [ ] Provider error triggers alert email when `RESEND_API_KEY` is set
- [ ] `npm run build` and `npm test` pass

## Deployment notes

- Configure Razorpay webhook URL: `https://YOUR_APP/api/webhooks/razorpay`
- Vercel cron runs daily at 00:30 UTC (`vercel.json`)
- Remove any local debug log artifacts before deploy
- Set `NGROK_DEV_ORIGIN` in `.env.local` when tunneling dev through ngrok (optional)
