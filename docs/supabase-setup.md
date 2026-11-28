# Supabase Integration & Cloud Setup Guide

Goalie Gen integrates [Supabase](https://supabase.com/) for optional user accounts, user profiles, favorite drills, and aggregated 1–5 star drill ratings while keeping all static pages, PDF/Word document generators, and unauthenticated browsing working without requiring Supabase credentials.

---

## 1. Architecture Summary

- **Database Schema & RLS:** `supabase/migrations/20261127000001_initial_supabase_schema.sql` defines `public.profiles`, `public.drills`, `public.drill_favorites`, and `public.drill_ratings`, plus trigger functions in a non-exposed `private` schema (`handle_new_user`, `sync_drill_favorite_stats`, `sync_drill_rating_stats`, `set_updated_at`).
- **Drill Metadata Seed & Sync:** [drills/](../drills/) remains the canonical source of truth. `npm run generate-drill-seed` regenerates `supabase/seed.sql`, and `npm run sync-drills` upserts drill metadata into `public.drills` without overwriting community `favorite_count` or `rating_*` stats.
- **Account Deletion Edge Function:** `supabase/functions/delete-account/index.ts` verifies the user's JWT and calls `auth.admin.deleteUser(user.id)` so cascading deletes cleanly remove profile, favorite, and rating rows and update aggregate counts.
- **Graceful Static Fallback:** When `GATSBY_SUPABASE_URL` and `GATSBY_SUPABASE_PUBLISHABLE_KEY` are unset (such as PR builds in `test-build.yml`), `getSupabaseClient()` returns `null` and account/rating/favorite UI controls stay hidden cleanly.

---

## 2. Local Development Setup (`supabase start`)

Prerequisites: Docker and the Supabase CLI (`npx supabase --version`).

1. Start the local Supabase stack (PostgreSQL, Auth, Edge Functions, Studio):

   ```bash
   npx supabase start
   ```

2. Apply the initial migration and seed all active drills from `supabase/seed.sql`:

   ```bash
   npx supabase db reset
   ```

3. Run Supabase security & performance advisors locally to confirm zero policy/index warnings:

   ```bash
   npx supabase db advisors
   ```

4. Copy `.env.example` to `.env.development` (gitignored) and populate the local values printed by `npx supabase status`:

   ```bash
   GATSBY_SITE_URL=http://localhost:8000
   GATSBY_SUPABASE_URL=http://127.0.0.1:54321
   GATSBY_SUPABASE_PUBLISHABLE_KEY=<local-publishable-or-anon-key>
   ```

5. Optional local Edge Function serving for testing account deletion:

   ```bash
   npx supabase functions serve delete-account
   ```

6. Start Gatsby locally:

   ```bash
   npm run develop
   ```

---

## 3. Cloud Setup: Supabase Pro (`main`) + Ephemeral PR Preview Branches

Goalie Gen targets **one Supabase Pro project** connected to `splk3/goalie-gen` on GitHub (`main` → `https://goaliegen.com`), with **ephemeral PR-based Supabase branches** spun up only while needed for testing pull requests:

### Step 1: Create & Link the Production Supabase Project (`main`)

1. Create a **Pro** organization/project in the Supabase Dashboard (for example, `goalie-gen`).
2. Connect the `splk3/goalie-gen` GitHub repository in **Project Settings → Integrations → GitHub** with `main` as the production branch, and enable automatic **Branching** for pull requests.
3. Link your local CLI and verify migrations apply cleanly:

   ```bash
   npx supabase login
   npx supabase link --project-ref <prod-project-ref>
   npx supabase db push
   ```

### Step 2: Deploy the `delete-account` Edge Function

Deploy the Edge Function to production (`main`):

```bash
npx supabase functions deploy delete-account --project-ref <prod-project-ref>
```

> **CORS note:** By default, `delete-account` allows `http://localhost:8000` and `https://goaliegen.com`. For testing against a Cloudflare Pages PR preview URL on an ephemeral Supabase branch, set `ALLOWED_ORIGINS="https://<preview-host>.pages.dev"` as a branch secret on that ephemeral branch.

### Step 3: Sync Initial Drill Metadata

Run the sync script against production (or trigger the **Sync Drills to Supabase** GitHub Action manually via `workflow_dispatch`):

```bash
SUPABASE_URL="https://<prod-project-ref>.supabase.co" \
SUPABASE_SECRET_KEY="<prod-service-role-or-secret-key>" \
npm run sync-drills
```

(Ephemeral PR branches automatically execute `supabase/migrations/` and `supabase/seed.sql` when created, so all active drills are seeded automatically for PR tests.)

---

## 4. Authentication & Google OAuth Configuration

Configure these Auth settings on `main` (and temporarily on an ephemeral PR branch if testing OAuth or CORS previews — note that Supabase Branching initializes new branches with placeholder OAuth/SMTP secrets for security):

1. **Auth → URL Configuration**:
   - **Site URL**: `https://goaliegen.com`
   - **Redirect URLs** allowlist:
     - `http://localhost:8000/auth/callback`
     - `https://goaliegen.com/auth/callback`
   - _(When testing a PR preview domain, temporarily add its wildcard/preview callback URL to the ephemeral Supabase branch only.)_
2. **Auth → Providers → Email**:
   - Enable Email provider and **Confirm email** (`enable_confirmations = true`) so unverified accounts cannot submit ratings.
3. **Auth → Providers → Google**:
   - In Google Cloud Console, create an OAuth 2.0 Web Client and add Authorized Redirect URIs:
     - `https://<prod-project-ref>.supabase.co/auth/v1/callback`
     - _(When testing OAuth on an ephemeral PR branch, temporarily add `https://<pr-branch-ref>.supabase.co/auth/v1/callback` and set `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET` on that branch, then remove them when the branch is deleted.)_
4. **Custom SMTP (Recommended for Production)**:
   - Configure custom SMTP under **Project Settings → Auth → SMTP Settings** (e.g., Resend or Postmark on `goaliegen.com`) to avoid Supabase's built-in email rate limits for signups, magic links, and password resets.

---

## 5. CI/CD & Hosting Environment Variables

### Drill Metadata Sync Workflow (`.github/workflows/sync-drills.yml`)

Runs on pushes to `main` touching `drills/**`, `scripts/lib/drillMetadata.ts`, or `scripts/sync-drills-to-supabase.ts` (and `workflow_dispatch`). Configure the GitHub **`production`** environment with these **Secrets**:

- `SUPABASE_URL` → `https://<prod-project-ref>.supabase.co`
- `SUPABASE_SECRET_KEY` → `<prod-secret-or-service-role-key>` (never prefix with `GATSBY_`)

### Cloudflare Pages (`goaliegen.com`)

In Cloudflare Pages **Settings → Environment variables → Production**:

- `GATSBY_SITE_URL` = `https://goaliegen.com`
- `GATSBY_SUPABASE_URL` = `https://<prod-project-ref>.supabase.co`
- `GATSBY_SUPABASE_PUBLISHABLE_KEY` = `<prod-publishable-key>`

For Cloudflare Pages **Preview** deployments paired with an ephemeral Supabase PR branch, set temporary `GATSBY_SUPABASE_URL` and `GATSBY_SUPABASE_PUBLISHABLE_KEY` values pointing to the ephemeral branch while testing, then delete the Supabase PR branch when done.
