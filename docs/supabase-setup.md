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
   GATSBY_SITE_URL=https://dev.goaliegen.com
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

## 3. Cloud Setup: Supabase Pro + Persistent `dev` Branch

Goalie Gen targets **one Supabase Pro project** linked to GitHub (`main` → `goaliegen.com`, persistent `dev` branch → `dev.goaliegen.com`):

### Step 1: Create & Link the Supabase Project

1. Create a **Pro** organization/project in the Supabase Dashboard (for example, `goalie-gen`).
2. Connect the `splk3/goalie-gen` GitHub repository in **Project Settings → Integrations → GitHub** with `main` as the production branch.
3. Create a **persistent** branch named `dev` mapped to the `dev` Git branch (so `dev.goaliegen.com` has an isolated database, auth user pool, and one-click/CLI branch resets via `supabase branches reset`).
4. Link your local CLI and verify migrations apply cleanly:

   ```bash
   npx supabase login
   npx supabase link --project-ref <prod-project-ref>
   npx supabase db push
   ```

### Step 2: Deploy the `delete-account` Edge Function

Deploy the Edge Function to both `main` and the persistent `dev` branch:

```bash
npx supabase functions deploy delete-account --project-ref <prod-project-ref>
npx supabase functions deploy delete-account --project-ref <dev-branch-project-ref>
```

### Step 3: Sync Initial Drill Metadata

Run the sync script against each environment (or trigger the **Sync Drills to Supabase** GitHub Action manually via `workflow_dispatch`):

```bash
SUPABASE_URL="https://<project-or-branch-ref>.supabase.co" \
SUPABASE_SECRET_KEY="<service-role-or-secret-key>" \
npm run sync-drills
```

---

## 4. Authentication & Google OAuth Configuration

Repeat these Auth settings on **both** the `main` production instance and the persistent `dev` branch (remembering that Supabase Branching initializes branches with placeholder OAuth/SMTP secrets for security):

1. **Auth → URL Configuration**:
   - **Site URL**:
     - Production (`main`): `https://goaliegen.com`
     - Persistent `dev` branch: `https://dev.goaliegen.com`
   - **Redirect URLs** allowlist:
     - `http://localhost:8000/auth/callback`
     - `https://dev.goaliegen.com/auth/callback`
     - `https://goaliegen.com/auth/callback`
2. **Auth → Providers → Email**:
   - Enable Email provider and **Confirm email** (`enable_confirmations = true`) so unverified accounts cannot submit ratings.
3. **Auth → Providers → Google**:
   - In Google Cloud Console, create an OAuth 2.0 Web Client and add Authorized Redirect URIs:
     - `https://<prod-project-ref>.supabase.co/auth/v1/callback`
     - `https://<dev-branch-ref>.supabase.co/auth/v1/callback`
   - Configure the Google Client ID and Client Secret in Supabase Auth settings for `main`, and set branch secrets (`SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` / `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`) on the `dev` branch.
4. **Custom SMTP (Recommended for Production)**:
   - Configure custom SMTP under **Project Settings → Auth → SMTP Settings** (e.g., Resend or Postmark on `goaliegen.com`) to avoid Supabase's built-in email rate limits for signups, magic links, and password resets.

---

## 5. CI/CD & Hosting Environment Variables

### GitHub Pages (`dev.goaliegen.com` via `.github/workflows/deploy.yml`)

In GitHub repository **Settings → Variables → Actions** (or the `github-pages` environment variables):

- `GATSBY_SUPABASE_URL` → `https://<dev-branch-ref>.supabase.co`
- `GATSBY_SUPABASE_PUBLISHABLE_KEY` → `<dev-branch-publishable-key>`

### Drill Metadata Sync Workflow (`.github/workflows/sync-drills.yml`)

Configure GitHub Environments **`development`** (for `dev`) and **`production`** (for `main`) with these repository/environment **Secrets**:

- `SUPABASE_URL` → `https://<branch-or-prod-ref>.supabase.co`
- `SUPABASE_SECRET_KEY` → `<branch-or-prod-secret-or-service-role-key>` _(never prefix with `GATSBY_`)\_

### Cloudflare Pages (`goaliegen.com`)

In Cloudflare Pages **Settings → Environment variables → Production**:

- `GATSBY_SITE_URL` = `https://goaliegen.com`
- `GATSBY_SUPABASE_URL` = `https://<prod-project-ref>.supabase.co`
- `GATSBY_SUPABASE_PUBLISHABLE_KEY` = `<prod-publishable-key>`
