# GymOS + n8n Automation Setup Guide

This directory contains ready-to-import **n8n** workflows connecting **GymOS** (`https://gymos.alinmasih.site/`) with **n8n** (`https://n8n.alinmasih.site/`), **Gmail**, and **Razorpay**.

## 1. Apply Database Migration & Environment Variables

1. Run the SQL migration in Supabase:
   - [0008_automation_followups.sql](file:///home/obake/saas/vibe-coding-starter/supabase/migrations/0008_automation_followups.sql)
2. Set `N8N_API_SECRET` (at least 16 characters, e.g. `openssl rand -hex 24`) in GymOS `.env.local` and your production hosting environment (`https://gymos.alinmasih.site/`).

## 2. Configure Credentials in n8n (`https://n8n.alinmasih.site/`)

1. **GymOS Bearer Auth** (`Header Auth` credential):
   - **Name**: `Authorization`
   - **Value**: `Bearer <your-N8N_API_SECRET>`
   - Attach this credential to all `GymOS Daily Sync`, `Mark ...`, and `Fetch Daily Owner Report` HTTP Request nodes.
2. **Gmail OAuth2** (`Gmail OAuth2` credential):
   - Connect your **Gmail** account in n8n under **Credentials → Gmail OAuth2**.
   - Select this credential on every **Gmail** (`n8n-nodes-base.gmail`) node in the 4 workflows.

## 3. Import Workflows into n8n

Import the 4 JSON files from `n8n/workflows/`:
1. `01-trial-registration-welcome.json` — Sends welcome email on `trial.created`.
2. `02-daily-status-and-reminders.json` — Runs daily at 9:00 AM IST:
   - Updates expired trials & memberships.
   - Sends email + `/enroll/[token]` plan selection link when a trial ends.
   - Marks trials as **Did Not Respond** after 24 hours and sends daily follow-ups (up to 5 times).
   - Sends 2-day pre-expiry renewal reminders with a `/enroll/[token]` renewal link.
   - Sends 3-day pending payment reminders with the Razorpay Payment Link.
3. `03-razorpay-payment-confirmation.json` — Sends email confirmation + receipt link on `payment.successful`.
4. `04-daily-owner-report.json` — Runs daily at 9:00 PM IST and sends the owner an email summary (new trials, conversions, no-response count, expiring/expired plans, fees paid).

## 4. Register GymOS Webhooks (`/integrations`)

In GymOS (`https://gymos.alinmasih.site/integrations`), add two webhooks:
1. **Trial Welcome Webhook**:
   - URL: `https://n8n.alinmasih.site/webhook/gymos-events`
   - Events: `trial.created`
2. **Payment Confirmation Webhook**:
   - URL: `https://n8n.alinmasih.site/webhook/gymos-payment-events`
   - Events: `payment.successful`

