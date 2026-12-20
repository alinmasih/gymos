# GymOS Production Deployment Guide (Vercel + Cloudflare + Supabase)

This runbook covers deploying **GymOS** on **Vercel (Free Hobby Tier)** with a **Cloudflare-managed domain**, **Supabase PostgreSQL & Auth**, **Razorpay Webhooks**, and **n8n Automations**.

---

## 1. Prerequisites

1. GitHub repository synced (`origin`: `https://github.com/alinmasih/gymos.git`).
2. Supabase project (`gymos`) with all migrations pushed (`0001` through `0007`).
3. Cloudflare-managed domain (e.g., `gymos.yourdomain.com` or apex `yourdomain.com`).
4. Razorpay account (Test or Live API keys + Webhook secret).

---

## 2. Database Migration Verification

Confirm all migrations are applied to the remote Supabase project before deploying:

```bash
npx supabase db push --remote --dry-run
```

If any migration is pending:

```bash
npx supabase db push --remote --yes
```

---

## 3. Deploy to Vercel (Free Hobby Tier)

1. Go to **Vercel Dashboard -> Add New -> Project** and import `alinmasih/gymos`.
2. Framework Preset is automatically detected as **Next.js** (see `vercel.json`).
3. Add the following **Environment Variables** in Vercel (`Settings -> Environment Variables`):
   - `NEXT_PUBLIC_APP_URL` = `https://yourdomain.com`
   - `NEXT_PUBLIC_SUPABASE_URL` = your Supabase URL
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` = your Supabase publishable/anon key
   - `SUPABASE_SERVICE_ROLE_KEY` = your Supabase service role secret (Server-only)
   - `RAZORPAY_KEY_ID` = Razorpay Key ID
   - `RAZORPAY_KEY_SECRET` = Razorpay Key Secret
   - `RAZORPAY_WEBHOOK_SECRET` = Razorpay Webhook Secret
   - `N8N_WEBHOOK_BASE_URL` = *(optional)* default n8n webhook base URL
   - `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` = *(optional)* Upstash Redis REST credentials for distributed rate limiting
4. Click **Deploy**.

---

## 4. Connect Your Cloudflare Domain

1. In Vercel: **Project -> Settings -> Domains -> Add** your domain (e.g. `yourdomain.com` or `app.yourdomain.com`).
2. In Cloudflare DNS (`DNS -> Records`), add the exact record Vercel displays:
   - **Apex domain (`@`)**: `A` record pointing to `76.76.21.21`
   - **Subdomain (`www` or `app`)**: `CNAME` record pointing to `cname.vercel-dns.com`
3. Set Proxy status to **DNS Only (grey cloud)** while Vercel issues the TLS certificate.
   - If you later enable Cloudflare Proxy (orange cloud), set **SSL/TLS -> Overview** to **Full (strict)** to avoid redirect loops.

---

## 5. Update Supabase Auth & Razorpay Webhooks

### Supabase Auth URLs
In **Supabase Dashboard -> Authentication -> URL Configuration**:
- **Site URL**: `https://yourdomain.com`
- **Redirect URLs**: Add:
  - `https://yourdomain.com/auth/callback`
  - `https://yourdomain.com/reset-password`

### Razorpay Webhook
In **Razorpay Dashboard -> Account & Settings -> Webhooks**:
- **Webhook URL**: `https://yourdomain.com/api/webhooks/razorpay`
- **Secret**: Must match `RAZORPAY_WEBHOOK_SECRET` in Vercel
- **Active Events**:
  - `payment_link.paid`
  - `payment.captured`
  - `payment.failed`
  - `refund.created`

---

## 6. Monitoring & Operations

- **Healthcheck Endpoint**: `GET https://yourdomain.com/api/health` returns `200 { ok: true, database: "connected" }`. Point Cloudflare Health Checks or UptimeRobot (free) to this URL.
- **Application & Error Logs**: Check **Vercel -> Logs** for runtime API/Server Action errors.
- **Webhook Idempotency & Failures**: Inspect `webhook_events` in Supabase SQL Editor for any `processing_status = 'failed'` rows.
- **n8n Delivery Logs**: Owners/Managers can inspect failed deliveries and trigger **Retry** directly in `/integrations`.
- **Import Errors**: Failed spreadsheet rows are recorded in `member_import_errors` and downloadable as CSV from `/members/import`.

---

## 7. Backup & Recovery Strategy

- **Supabase Free Tier**: Automatic daily backups and Point-in-Time Recovery (PITR) are **not** included on the Supabase Free plan. Upgrade to **Supabase Pro** for automated daily backups / PITR before onboarding high-volume paying gyms.
- **Manual Logical Backups**: Take periodic logical snapshots using `pg_dump` or Supabase CLI:
  ```bash
  npx supabase db dump --remote -f backup-$(date +%F).sql
  ```
- **Schema Rollback Safety**: All schema changes live in version-controlled SQL migrations (`supabase/migrations/0001_*` through `0007_*`). Test new migrations on a staging branch or `--dry-run` before applying to production.

---

## 8. Post-Deploy Production Smoke Checklist

1. Visit `https://yourdomain.com/api/health` -> verify `200` and `"database": "connected"`.
2. Visit `https://yourdomain.com/` -> verify landing page loads with HTTPS and dark-first styling.
3. Sign in at `https://yourdomain.com/login` -> verify redirect to `/dashboard`.
4. Open `/members`, `/plans`, `/payments`, `/reports`, and `/integrations` -> verify zero console errors.
5. Verify unauthenticated `https://yourdomain.com/api/members` returns `401`.
