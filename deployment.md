# Deployment Guide

This app is designed as private single-user software. Access is enforced in two places:

1. Next.js middleware only allows the configured email through.
2. Supabase Row Level Security only allows the allowlisted user to read or write the synced study snapshot.

## 1. Prerequisites

- Node.js 20 or newer
- npm, pnpm, or yarn
- A Supabase project
- A Vercel account
- Your private login email address

## 2. Install Locally

```bash
npm install
cp .env.example .env.local
```

Fill in `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
ALLOWED_USER_EMAIL=your-email@example.com
NEXT_PUBLIC_ALLOWED_EMAIL=your-email@example.com
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
OPENAI_FLASHCARD_MODEL=gpt-4.1-mini
```

`NEXT_PUBLIC_ALLOWED_EMAIL` is only used to prefill and validate the login form. `ALLOWED_USER_EMAIL` is the server-side middleware gate.
`OPENAI_API_KEY` is optional. If it is missing, the app falls back to the built-in deterministic card generator.

Run the app:

```bash
npm run dev
```

Open `http://localhost:3000`.

## 3. Configure Supabase

In Supabase, open **SQL Editor** and run `supabase/schema.sql`.

Before running it, replace:

```sql
values ('you@example.com')
```

with your real email.

The schema creates:

- `allowed_users`: the private email allowlist
- `study_snapshots`: one synced JSON document per authenticated user
- RLS policies that require both `auth.uid() = user_id` and an allowlisted email

## 4. Configure Supabase Auth

In Supabase Auth settings:

- Enable email magic-link sign-in.
- Add your deployed URL as the Site URL after Vercel deployment.
- Add this redirect URL:

```text
https://YOUR_VERCEL_DOMAIN.vercel.app/auth/callback
```

For stricter access, disable open public signups if your Supabase plan/settings expose that option, then manually create your own user in the Supabase dashboard. Even if another user signs up, the app middleware and RLS policies still block their data access.

## 5. Deploy to Vercel

Push this project to GitHub, then import it into Vercel.

Set these Vercel environment variables:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_SUPABASE_ANON_KEY
ALLOWED_USER_EMAIL=your-email@example.com
NEXT_PUBLIC_ALLOWED_EMAIL=your-email@example.com
OPENAI_API_KEY=YOUR_OPENAI_API_KEY
OPENAI_FLASHCARD_MODEL=gpt-4.1-mini
```

Deploy with the default Vercel Next.js settings.

After deployment, return to Supabase Auth settings and set:

```text
Site URL: https://YOUR_VERCEL_DOMAIN.vercel.app
Redirect URL: https://YOUR_VERCEL_DOMAIN.vercel.app/auth/callback
```

## 6. Security Checklist

- Use a private GitHub repository if your notes or future fixtures contain personal material.
- Keep `.env.local` out of git.
- Do not expose the Supabase service-role key to the browser or Vercel client env vars.
- Keep `ALLOWED_USER_EMAIL` set in Vercel.
- Keep the `allowed_users` table limited to your email.
- Confirm RLS is enabled on `study_snapshots`.
- Confirm unauthenticated visits redirect to `/login`.
- Test with a different email and verify it cannot access the app.

## 7. Current MVP Notes

The first implementation stores the full study state as a per-user JSON snapshot. That keeps sync simple while the product surface is still changing. When the workflow settles, the next backend step is to normalize the snapshot into dedicated tables for flashcards, paste entries, review logs, tags, and challenge sessions.
