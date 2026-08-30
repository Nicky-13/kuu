# Kuu (ကူ)

Managed home-repair marketplace for Mandalay, Myanmar. Monorepo containing a
single Expo Router app that serves customers, technicians, and admins, plus a
shared package with types, the Supabase client, and validation schemas.

## Structure

```
apps/mobile/         Expo Router app with role-based route groups:
                        app/(auth)/      sign-in, sign-up, OTP verification
                        app/(customer)/  booking, job tracking, profile
                        app/(worker)/    job feed, active work, earnings
                        app/(admin)/     users, workers, jobs
packages/shared/      Shared TS types, Supabase client, Zod schemas, constants
supabase/schema.sql   Full DB schema: enums, tables, RLS policies, triggers
```

## Setup

1. Install dependencies from the repo root (npm workspaces hoist shared deps):

   ```bash
   npm install
   ```

2. Create a Supabase project, then run `supabase/schema.sql` in the SQL editor
   (or `supabase db push` if you have the CLI linked).

3. Copy the env template and fill in your project's URL/anon key:

   ```bash
   cp apps/mobile/.env.example apps/mobile/.env
   ```

4. Start the app:

   ```bash
   npm run mobile
   ```

## Notes

- One app, one Supabase project — a user's `role` in `public.profiles`
  (customer/worker/admin) is what routes them into the right group of
  screens and what the RLS policies key off of.
- The OTP verification screen is a UI stub (`app/(auth)/verify-otp.tsx`)
  since no SMS provider is configured yet. Sign-up currently uses
  email/password under the hood; wire up `supabase.auth.signInWithOtp` /
  `verifyOtp` once Twilio (or another SMS provider) is set up in the
  Supabase project's Auth settings.
- New workers start with `worker_profiles.is_verified = false`. Flip that
  flag from the Supabase dashboard (or an admin tool, once built) to let a
  technician start accepting jobs — the worker app shows a pending-approval
  banner until then.
- `packages/shared/src/types/database.ts` is hand-maintained to mirror
  `supabase/schema.sql`. If you have the Supabase CLI linked to your project,
  prefer regenerating it: `supabase gen types typescript --project-id <id> > packages/shared/src/types/database.ts`.
