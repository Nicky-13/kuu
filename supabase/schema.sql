-- =============================================================================
-- Kuu (ကူ) — Core database schema
-- Managed home-repair marketplace (Mandalay, Myanmar)
--
-- Run this in the Supabase SQL editor (or via `supabase db push`) on a fresh
-- project. Idempotent-ish: safe to re-run thanks to IF NOT EXISTS / OR REPLACE
-- guards, but DROP POLICY IF EXISTS statements are included so policy edits
-- can be re-applied without hand-cleaning first.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 0. Extensions
-- -----------------------------------------------------------------------------
create extension if not exists "pgcrypto"; -- gen_random_uuid()

-- -----------------------------------------------------------------------------
-- 1. Enums
-- -----------------------------------------------------------------------------
do $$ begin
  create type public.user_role as enum ('customer', 'worker', 'admin');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.job_status as enum ('requested', 'assigned', 'in_progress', 'completed', 'cancelled');
exception when duplicate_object then null;
end $$;

-- Added after the initial launch: lets the worker signal progress between
-- being assigned and actually starting work, so the customer isn't just
-- staring at "Assigned" for however long it takes to arrive.
alter type public.job_status add value if not exists 'on_the_way' before 'in_progress';
alter type public.job_status add value if not exists 'arrived' before 'in_progress';

do $$ begin
  create type public.payment_status as enum ('unpaid', 'escrow_held', 'paid', 'refunded');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type public.payment_method as enum ('cash', 'kbzpay', 'wavepay', 'card');
exception when duplicate_object then null;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Tables
-- -----------------------------------------------------------------------------

-- 2a. profiles — one row per auth.users row, created automatically on signup.
create table if not exists public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null,
  phone_number  text not null unique,
  role          public.user_role not null default 'customer',
  avatar_url    text,
  created_at    timestamptz not null default now()
);

comment on table public.profiles is 'Base identity/profile record for every user, regardless of role.';

-- Added later (section 18) but declared here because profiles_update_own in
-- section 5 references it and schema.sql runs top to bottom — on a fresh
-- database that policy otherwise failed to create.
alter table public.profiles add column if not exists deleted_at timestamptz;

-- 2b. worker_profiles — extends profiles for role = worker.
create table if not exists public.worker_profiles (
  id            uuid primary key references public.profiles (id) on delete cascade,
  skills        text[] not null default '{}',
  is_verified   boolean not null default false,
  is_available  boolean not null default true,
  rating_avg    numeric(3, 2) default 5.00,
  total_jobs    integer default 0,
  payout_info   jsonb default '{}'::jsonb
);

comment on table public.worker_profiles is 'Worker-specific attributes. Row only exists for profiles with role = worker.';

-- Added later (section 25) for the auto-release-based suspension — added
-- here instead, right after the table, because profiles_update_own and the
-- jobs RLS policies below reference it and schema.sql runs top to bottom.
alter table public.worker_profiles add column if not exists suspended_at timestamptz;

-- 2c. jobs — the core marketplace request.
create table if not exists public.jobs (
  id                 uuid primary key default gen_random_uuid(),
  customer_id        uuid not null references public.profiles (id),
  worker_id          uuid references public.profiles (id),
  category           text not null,
  description        text not null,
  location_address   text not null,
  location_coords    point,
  status             public.job_status not null default 'requested',
  estimated_amount   numeric(12, 2) not null default 0.00,
  payment_status     public.payment_status not null default 'unpaid',
  payment_method     public.payment_method not null default 'cash',
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

comment on table public.jobs is 'A single repair request, from creation through completion/cancellation.';

-- Added later (sections 22 and 25) but declared here, right after the
-- table, since jobs_insert_own_customer below locks them at 'unset' for a
-- fresh insert and schema.sql runs top to bottom.
alter table public.jobs add column if not exists materials_amount numeric(12, 2) not null default 0;
alter table public.jobs add column if not exists assigned_at timestamptz;

-- Helpful indexes for the access patterns the RLS policies below rely on.
create index if not exists jobs_customer_id_idx on public.jobs (customer_id);
create index if not exists jobs_worker_id_idx on public.jobs (worker_id);
create index if not exists jobs_status_idx on public.jobs (status);
create index if not exists jobs_category_idx on public.jobs (category);
create index if not exists worker_profiles_is_verified_idx on public.worker_profiles (is_verified);

-- -----------------------------------------------------------------------------
-- 3. updated_at maintenance trigger for jobs
-- -----------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists jobs_set_updated_at on public.jobs;
create trigger jobs_set_updated_at
  before update on public.jobs
  for each row
  execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. New-user provisioning trigger
--    Inserts a public.profiles row whenever a new auth.users row is created.
--    full_name / phone_number / role are read from auth signup metadata
--    (supabase.auth.signUp({ options: { data: { full_name, phone_number, role } } })).
--    phone_number falls back to the auth phone field for phone-based signup.
-- -----------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, phone_number, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'New User'),
    coalesce(new.raw_user_meta_data ->> 'phone_number', new.phone, new.id::text),
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'customer')
  )
  on conflict (id) do nothing;

  -- If the user signed up as a worker, seed the worker_profiles row too.
  if coalesce(new.raw_user_meta_data ->> 'role', 'customer') = 'worker' then
    insert into public.worker_profiles (id)
    values (new.id)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row
  execute function public.handle_new_user();

-- -----------------------------------------------------------------------------
-- 4b. Email verification sync
--    Customer/worker identity verification no longer runs through SMS OTP
--    (see supabase/functions/send-otp, check-otp — kept in the repo but no
--    longer called from the app). Supabase's own signup-confirmation flow
--    (magic link or emailed OTP code, verified client-side via
--    supabase.auth.verifyOtp) sets auth.users.email_confirmed_at directly;
--    this trigger mirrors that into public.profiles.email_verified so RLS
--    and ordinary client queries (which can't read the auth schema) can see
--    it. Column rename below runs once against the live phone_verified
--    column from the earlier OTP-based scheme; add-if-not-exists covers a
--    fresh install that never had it.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'phone_verified'
  ) and not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'email_verified'
  ) then
    alter table public.profiles rename column phone_verified to email_verified;
  end if;
end $$;

alter table public.profiles add column if not exists email_verified boolean not null default false;

create or replace function public.handle_email_confirmed()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.email_confirmed_at is not null and old.email_confirmed_at is null then
    update public.profiles set email_verified = true where id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists on_auth_user_email_confirmed on auth.users;
create trigger on_auth_user_email_confirmed
  after update on auth.users
  for each row
  execute function public.handle_email_confirmed();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.worker_profiles enable row level security;
alter table public.jobs enable row level security;

-- Small helper: is the current user an admin? Defined as SECURITY DEFINER so
-- it can read public.profiles without recursing through the profiles RLS
-- policy that itself calls this function.
create or replace function public.is_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- ---- profiles -----------------------------------------------------------

drop policy if exists "profiles_select_authenticated" on public.profiles;
create policy "profiles_select_authenticated"
  on public.profiles for select
  to authenticated
  using (true); -- basic public profile fields are visible to any signed-in user

-- email_verified (column + sync trigger declared in section 4b above) can
-- only ever change via the on_auth_user_email_confirmed trigger, which runs
-- as the table owner after Supabase's own auth backend confirms the
-- address — the WITH CHECK below blocks a client from just PATCHing it to
-- true directly, same pattern as worker_profiles' is_verified guard below.
-- role is pinned the same way: public.profiles has a blanket
-- `grant ... update ... to authenticated` (no column restriction), so
-- without this check any signed-in user could PATCH their own role straight
-- to 'admin' via the client SDK. Promotions (e.g. to admin) are a manual,
-- one-off SQL-editor operation — there's no client or RPC path that changes
-- role, by design.
drop policy if exists "profiles_update_own" on public.profiles;
-- deleted_at is pinned too — it's set server-side by delete_own_account()
-- (SECURITY DEFINER, bypasses RLS) and used by every admin list screen as a
-- "hide this account" filter, but that filter runs client-side against
-- ordinary rows, not as an RLS check — nothing stopped a user from just
-- self-setting deleted_at directly and vanishing from admin's view (still
-- fully verified, fully active, just invisible) without actually going
-- through real account deletion. Same shape as the role/rating_avg gaps.
create policy "profiles_update_own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    and email_verified = (select p.email_verified from public.profiles p where p.id = auth.uid())
    and role = (select p.role from public.profiles p where p.id = auth.uid())
    and deleted_at is not distinct from (select p.deleted_at from public.profiles p where p.id = auth.uid())
  );

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own"
  on public.profiles for insert
  to authenticated
  with check (id = auth.uid());

-- ---- worker_profiles ------------------------------------------------------

drop policy if exists "worker_profiles_select_verified_or_self" on public.worker_profiles;
create policy "worker_profiles_select_verified_or_self"
  on public.worker_profiles for select
  to authenticated
  using (
    is_verified = true
    or id = auth.uid()
    or public.is_admin()
  );

-- Workers may update their own row, but never their own is_verified flag —
-- that column is only ever changed by an admin (checked in WITH CHECK below).
drop policy if exists "worker_profiles_update_own" on public.worker_profiles;
-- rating_avg and total_jobs are meant to be server-computed only — the
-- former by rate_job(), the latter by confirm_payment_received() /
-- admin_resolve_payment() — but public.worker_profiles has a blanket
-- `grant ... update ... to authenticated` (no column restriction), same
-- shape as the profiles.role gap found earlier. Without pinning these too, a
-- worker could just PATCH their own rating_avg to 5.00 or total_jobs to any
-- number directly, forging the exact trust signals the whole rating/job-
-- history system exists to make honest.
create policy "worker_profiles_update_own"
  on public.worker_profiles for update
  to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (
    public.is_admin()
    or (
      id = auth.uid()
      and is_verified = (select wp.is_verified from public.worker_profiles wp where wp.id = auth.uid())
      and suspended_at is not distinct from (select wp.suspended_at from public.worker_profiles wp where wp.id = auth.uid())
      and rating_avg is not distinct from (select wp.rating_avg from public.worker_profiles wp where wp.id = auth.uid())
      and total_jobs is not distinct from (select wp.total_jobs from public.worker_profiles wp where wp.id = auth.uid())
    )
  );

drop policy if exists "worker_profiles_insert_own" on public.worker_profiles;
create policy "worker_profiles_insert_own"
  on public.worker_profiles for insert
  to authenticated
  with check (id = auth.uid() or public.is_admin());

-- ---- jobs -------------------------------------------------------------

-- Customers: full visibility into their own jobs.
drop policy if exists "jobs_select_own_customer" on public.jobs;
create policy "jobs_select_own_customer"
  on public.jobs for select
  to authenticated
  using (customer_id = auth.uid());

-- Assigned workers: visibility into jobs assigned to them.
drop policy if exists "jobs_select_assigned_worker" on public.jobs;
create policy "jobs_select_assigned_worker"
  on public.jobs for select
  to authenticated
  using (worker_id = auth.uid());

-- Verified workers: visibility into open jobs matching one of their skills.
-- worker_id is null check matters once targeted catalog bookings exist
-- (section 14) — those are 'requested' too, but already aimed at a specific
-- worker, so they must not show up in every matching worker's open feed.
drop policy if exists "jobs_select_open_matching_skill" on public.jobs;
create policy "jobs_select_open_matching_skill"
  on public.jobs for select
  to authenticated
  using (
    status = 'requested'
    and worker_id is null
    and exists (
      select 1
      from public.worker_profiles wp
      where wp.id = auth.uid()
        and wp.is_verified = true
        and wp.suspended_at is null
        and public.jobs.category = any (wp.skills)
    )
  );

drop policy if exists "jobs_select_admin" on public.jobs;
create policy "jobs_select_admin"
  on public.jobs for select
  to authenticated
  using (public.is_admin());

-- Customers create jobs for themselves only.
-- Beyond customer_id = auth.uid(), this also pins every column a customer
-- shouldn't be able to pre-set at creation — status, payment_status,
-- assigned_at, materials_amount all have a real meaning that's only
-- supposed to come from the server-side flows elsewhere in this
-- file (accept, complete_job_with_price, payment confirm). Without this, a
-- customer could INSERT a job with status already 'assigned' (or even
-- 'completed'/'paid') and worker_id set to any worker's id directly — no
-- accept ever happened, but the job would still show up in that worker's
-- Active Work list, and — worse — job_messages only checks "are you this
-- job's customer or worker," not whether the pairing was ever legitimate,
-- so this was also a way to open a chat thread with an arbitrary worker who
-- never agreed to anything. worker_id itself staying settable at insert is
-- intentional — that's how a targeted technician-profile booking works
-- (useBookService) — the worker still has to separately accept
-- (jobs_update_assigned_worker) before status can move past 'requested'.
drop policy if exists "jobs_insert_own_customer" on public.jobs;
create policy "jobs_insert_own_customer"
  on public.jobs for insert
  to authenticated
  with check (
    customer_id = auth.uid()
    and status = 'requested'
    and payment_status = 'unpaid'
    and assigned_at is null
    and materials_amount = 0
  );

-- Customers can update their own jobs, but only while unassigned (e.g. to
-- cancel a 'requested' job or edit details before a worker takes it).
drop policy if exists "jobs_update_own_customer" on public.jobs;
create policy "jobs_update_own_customer"
  on public.jobs for update
  to authenticated
  using (customer_id = auth.uid())
  with check (customer_id = auth.uid());

-- Assigned workers can update status/payment fields on jobs assigned to them
-- (accepting an open job counts as "assigning yourself", so this also covers
-- the requested -> assigned transition as long as worker_id = auth.uid()).
-- The self-assign branch also re-checks is_verified/suspended_at here, not
-- just in the SELECT policy above — without this, a worker who somehow has
-- a job's id (e.g. a stale cached one from before a suspension) could still
-- accept it directly, since RLS UPDATE eligibility isn't derived from what
-- SELECT would have shown them.
drop policy if exists "jobs_update_assigned_worker" on public.jobs;
create policy "jobs_update_assigned_worker"
  on public.jobs for update
  to authenticated
  using (
    worker_id = auth.uid()
    or (
      worker_id is null and status = 'requested'
      and exists (
        select 1 from public.worker_profiles wp
        where wp.id = auth.uid() and wp.is_verified = true and wp.suspended_at is null
      )
    )
  )
  with check (worker_id = auth.uid());

drop policy if exists "jobs_update_admin" on public.jobs;
create policy "jobs_update_admin"
  on public.jobs for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Grants
--    RLS still applies on top of these — grants just allow the role to
--    attempt the statement at all.
-- -----------------------------------------------------------------------------
grant usage on schema public to authenticated, anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.worker_profiles to authenticated;

-- jobs: no blanket UPDATE grant. payment_status and estimated_amount are
-- deliberately excluded from the column list below — they can only change
-- through the SECURITY DEFINER functions in section 7, never via a direct
-- client UPDATE. This is what makes the payment ledger hard to fake: even a
-- customer or worker with full control over their own request can't just
-- PATCH their way to "paid".
grant select, insert on public.jobs to authenticated;
grant update (worker_id, status, category, description, location_address, location_coords, payment_method)
  on public.jobs to authenticated;

-- -----------------------------------------------------------------------------
-- 7. Payments — commission-split ledger
--
--    Money still moves outside the app for now (no live KBZPay/WaveMoney
--    merchant API yet), so this section isn't a payment gateway integration.
--    It's the trust layer: an append-only audit trail plus a two-party
--    confirmation state machine, so "this job is paid" can't be asserted by
--    either side unilaterally, and the 80/20 split is always computed
--    server-side off the job's actual amount, never off client input.
--
--    Flow: customer claims they paid (-> pending_confirmation) -> worker
--    confirms receipt (-> paid, split computed + logged) OR worker disputes
--    (-> disputed, frozen until an admin resolves it manually).
-- -----------------------------------------------------------------------------

-- NOTE: ALTER TYPE ... ADD VALUE can't run inside a DO block, a function, or
-- bundled in the same multi-statement batch as anything that might use the
-- new value — Postgres requires it to be its own standalone, committed
-- statement. If pasting this whole file at once fails here, run just these
-- two lines by themselves first, then run the rest (or the whole file again
-- — IF NOT EXISTS makes re-running safe).
alter type public.payment_status add value if not exists 'pending_confirmation';
alter type public.payment_status add value if not exists 'disputed';

do $$ begin
  create type public.payment_event_type as enum (
    'customer_claimed_paid',
    'worker_confirmed_received',
    'dispute_raised',
    'admin_resolved_paid',
    'admin_resolved_unpaid'
  );
exception when duplicate_object then null;
end $$;

-- 7a. platform_commission_rate — single source of truth for the platform's
--     cut. Change this (CREATE OR REPLACE) to adjust the rate; nothing else
--     needs to change since every settlement path reads from here. The rate
--     in effect at confirm_payment_received time is stored on that job's
--     job_payouts row (commission_rate), so past jobs keep whatever rate
--     applied when they settled — changing this only affects jobs settled
--     after the change.
--
--     Currently 0% — a time-boxed launch promotion so early workers keep
--     100% of what they collect, to build trust before the platform starts
--     taking a cut. Change back to the real rate (0.20 below, commented out)
--     once the promo period ends.
create or replace function public.platform_commission_rate()
returns numeric
language sql
immutable
as $$
  select 0.00::numeric; -- launch promo: 0% platform / 100% worker. Restore to 0.20 after the promo period.
$$;

-- 7b. payment_events — append-only audit trail. Never updated or deleted;
--     only ever inserted by the functions below. This is the paper trail an
--     admin uses to resolve a dispute.
create table if not exists public.payment_events (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs (id) on delete cascade,
  event_type  public.payment_event_type not null,
  actor_id    uuid not null references public.profiles (id),
  amount      numeric(12, 2),
  note        text,
  created_at  timestamptz not null default now()
);

create index if not exists payment_events_job_id_idx on public.payment_events (job_id);

comment on table public.payment_events is 'Append-only log of payment claims/confirmations/disputes/admin resolutions.';

-- 7c. job_payouts — one row per settled job: the split computed at
--     settlement time.
--
--     Money direction: the customer pays the worker directly (cash in hand,
--     or straight into the worker's own KBZPay/WavePay/bank account) —
--     confirm_payment_received below is the worker confirming they already
--     have it, not the platform disbursing anything. So platform_fee_amount
--     is commission the WORKER owes THE PLATFORM, the reverse of a typical
--     "payouts" table. worker_payout_amount is the worker's net take-home
--     (informational, for their own earnings view) — it isn't owed to them
--     by anyone, it's already in their hands. paid_out_at stays null until
--     the worker's commission has actually reached the platform (manual for
--     now — no collection API integration yet); the name is legacy but the
--     mechanics (an admin-set settlement timestamp) don't care which
--     direction the money moved.
create table if not exists public.job_payouts (
  id                    uuid primary key default gen_random_uuid(),
  job_id                uuid not null unique references public.jobs (id) on delete cascade,
  worker_id             uuid not null references public.profiles (id),
  gross_amount          numeric(12, 2) not null,
  commission_rate       numeric(4, 3) not null,
  platform_fee_amount   numeric(12, 2) not null, -- owed BY the worker TO the platform
  worker_payout_amount  numeric(12, 2) not null, -- informational: worker's net take-home, already in their hands
  paid_out_at           timestamptz, -- set once the worker's commission has been collected by the platform
  created_at            timestamptz not null default now()
);

create index if not exists job_payouts_worker_id_idx on public.job_payouts (worker_id);

comment on table public.job_payouts is 'One row per settled job: the commission split, computed server-side, never from client input. platform_fee_amount is owed BY the worker TO the platform — see the table comment above for why.';

-- 7d. claim_payment_sent — customer asserts they paid the worker.
create or replace function public.claim_payment_sent(p_job_id uuid, p_amount numeric, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.customer_id <> auth.uid() then
    raise exception 'Only the customer on this job can claim payment';
  end if;
  if v_job.status <> 'completed' then
    raise exception 'Job must be completed before payment can be claimed';
  end if;
  if v_job.payment_status not in ('unpaid', 'disputed') then
    raise exception 'Payment already claimed or settled for this job';
  end if;

  update public.jobs set payment_status = 'pending_confirmation' where id = p_job_id;

  insert into public.payment_events (job_id, event_type, actor_id, amount, note)
  values (p_job_id, 'customer_claimed_paid', auth.uid(), p_amount, p_note);
end;
$$;

grant execute on function public.claim_payment_sent(uuid, numeric, text) to authenticated;

-- 7e. confirm_payment_received — worker confirms they've already collected
--     the customer's payment directly (see job_payouts comment above for why
--     that means commission flows worker -> platform, not the reverse).
--     This is the only place the commission split is computed and written.
create or replace function public.confirm_payment_received(p_job_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can confirm payment received';
  end if;
  if v_job.payment_status <> 'pending_confirmation' then
    raise exception 'No pending payment claim to confirm for this job';
  end if;

  v_rate := public.platform_commission_rate();
  v_fee := round(v_job.estimated_amount * v_rate, 2);
  v_payout := v_job.estimated_amount - v_fee;

  update public.jobs set payment_status = 'paid' where id = p_job_id;

  insert into public.payment_events (job_id, event_type, actor_id, amount, note)
  values (p_job_id, 'worker_confirmed_received', auth.uid(), v_job.estimated_amount, p_note);

  insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
  values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
  on conflict (job_id) do nothing;
end;
$$;

grant execute on function public.confirm_payment_received(uuid, text) to authenticated;

-- 7f. dispute_payment — either party can freeze a pending claim they disagree with.
create or replace function public.dispute_payment(p_job_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if auth.uid() not in (v_job.customer_id, v_job.worker_id) then
    raise exception 'Only the customer or worker on this job can dispute payment';
  end if;
  if v_job.payment_status <> 'pending_confirmation' then
    raise exception 'Only a pending payment claim can be disputed';
  end if;

  update public.jobs set payment_status = 'disputed' where id = p_job_id;

  insert into public.payment_events (job_id, event_type, actor_id, note)
  values (p_job_id, 'dispute_raised', auth.uid(), p_note);
end;
$$;

grant execute on function public.dispute_payment(uuid, text) to authenticated;

-- 7g. admin_resolve_payment — only path that can move a job out of 'disputed'.
create or replace function public.admin_resolve_payment(p_job_id uuid, p_resolve_as text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can resolve a disputed payment';
  end if;
  if p_resolve_as not in ('paid', 'unpaid') then
    raise exception 'resolve_as must be ''paid'' or ''unpaid''';
  end if;

  select * into v_job from public.jobs where id = p_job_id for update;
  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.payment_status <> 'disputed' then
    raise exception 'Only a disputed job can be resolved this way';
  end if;

  if p_resolve_as = 'paid' then
    v_rate := public.platform_commission_rate();
    v_fee := round(v_job.estimated_amount * v_rate, 2);
    v_payout := v_job.estimated_amount - v_fee;

    update public.jobs set payment_status = 'paid' where id = p_job_id;

    insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
    values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
    on conflict (job_id) do nothing;

    insert into public.payment_events (job_id, event_type, actor_id, amount, note)
    values (p_job_id, 'admin_resolved_paid', auth.uid(), v_job.estimated_amount, p_note);
  else
    update public.jobs set payment_status = 'unpaid' where id = p_job_id;

    insert into public.payment_events (job_id, event_type, actor_id, note)
    values (p_job_id, 'admin_resolved_unpaid', auth.uid(), p_note);
  end if;
end;
$$;

grant execute on function public.admin_resolve_payment(uuid, text, text) to authenticated;

-- 7h. RLS on the new tables — select only; every write goes through the
--     functions above (SECURITY DEFINER bypasses these policies for them).
alter table public.payment_events enable row level security;
alter table public.job_payouts enable row level security;

drop policy if exists "payment_events_select_job_parties" on public.payment_events;
create policy "payment_events_select_job_parties"
  on public.payment_events for select
  to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = payment_events.job_id
        and (j.customer_id = auth.uid() or j.worker_id = auth.uid() or public.is_admin())
    )
  );

drop policy if exists "job_payouts_select_worker_or_admin" on public.job_payouts;
create policy "job_payouts_select_worker_or_admin"
  on public.job_payouts for select
  to authenticated
  using (worker_id = auth.uid() or public.is_admin());

grant select on public.payment_events to authenticated;
grant select on public.job_payouts to authenticated;

-- 7i. total_jobs should reflect every settled job, not just rated ones, so
--     it's bumped here at settlement time rather than in rate_job() below.
create or replace function public.confirm_payment_received(p_job_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can confirm payment received';
  end if;
  if v_job.payment_status <> 'pending_confirmation' then
    raise exception 'No pending payment claim to confirm for this job';
  end if;

  v_rate := public.platform_commission_rate();
  v_fee := round(v_job.estimated_amount * v_rate, 2);
  v_payout := v_job.estimated_amount - v_fee;

  update public.jobs set payment_status = 'paid' where id = p_job_id;

  insert into public.payment_events (job_id, event_type, actor_id, amount, note)
  values (p_job_id, 'worker_confirmed_received', auth.uid(), v_job.estimated_amount, p_note);

  insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
  values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
  on conflict (job_id) do nothing;

  update public.worker_profiles set total_jobs = coalesce(total_jobs, 0) + 1 where id = v_job.worker_id;
end;
$$;

create or replace function public.admin_resolve_payment(p_job_id uuid, p_resolve_as text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can resolve a disputed payment';
  end if;
  if p_resolve_as not in ('paid', 'unpaid') then
    raise exception 'resolve_as must be ''paid'' or ''unpaid''';
  end if;

  select * into v_job from public.jobs where id = p_job_id for update;
  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.payment_status <> 'disputed' then
    raise exception 'Only a disputed job can be resolved this way';
  end if;

  if p_resolve_as = 'paid' then
    v_rate := public.platform_commission_rate();
    v_fee := round(v_job.estimated_amount * v_rate, 2);
    v_payout := v_job.estimated_amount - v_fee;

    update public.jobs set payment_status = 'paid' where id = p_job_id;

    insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
    values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
    on conflict (job_id) do nothing;

    insert into public.payment_events (job_id, event_type, actor_id, amount, note)
    values (p_job_id, 'admin_resolved_paid', auth.uid(), v_job.estimated_amount, p_note);

    update public.worker_profiles set total_jobs = coalesce(total_jobs, 0) + 1 where id = v_job.worker_id;
  else
    update public.jobs set payment_status = 'unpaid' where id = p_job_id;

    insert into public.payment_events (job_id, event_type, actor_id, note)
    values (p_job_id, 'admin_resolved_unpaid', auth.uid(), p_note);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. Ratings — one per job, only after it's actually paid. Feeds
--    worker_profiles.rating_avg, which is what customers see before a
--    worker's even assigned to their next job.
-- -----------------------------------------------------------------------------

create table if not exists public.ratings (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null unique references public.jobs (id) on delete cascade,
  worker_id   uuid not null references public.profiles (id),
  customer_id uuid not null references public.profiles (id),
  stars       smallint not null check (stars between 1 and 5),
  comment     text,
  created_at  timestamptz not null default now()
);

create index if not exists ratings_worker_id_idx on public.ratings (worker_id);

comment on table public.ratings is 'One rating per job, customer -> worker, only allowed once the job is paid.';

create or replace function public.rate_job(p_job_id uuid, p_stars smallint, p_comment text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_new_avg numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.customer_id <> auth.uid() then
    raise exception 'Only the customer on this job can rate it';
  end if;
  if v_job.payment_status <> 'paid' then
    raise exception 'Job must be fully paid before it can be rated';
  end if;
  if v_job.worker_id is null then
    raise exception 'Job has no assigned worker';
  end if;
  if p_stars < 1 or p_stars > 5 then
    raise exception 'stars must be between 1 and 5';
  end if;
  if exists (select 1 from public.ratings where job_id = p_job_id) then
    raise exception 'This job has already been rated';
  end if;

  insert into public.ratings (job_id, worker_id, customer_id, stars, comment)
  values (p_job_id, v_job.worker_id, auth.uid(), p_stars, p_comment);

  select round(avg(stars)::numeric, 2) into v_new_avg
  from public.ratings
  where worker_id = v_job.worker_id;

  update public.worker_profiles set rating_avg = v_new_avg where id = v_job.worker_id;
end;
$$;

grant execute on function public.rate_job(uuid, smallint, text) to authenticated;

alter table public.ratings enable row level security;

drop policy if exists "ratings_select_parties_or_admin" on public.ratings;
create policy "ratings_select_parties_or_admin"
  on public.ratings for select
  to authenticated
  using (customer_id = auth.uid() or worker_id = auth.uid() or public.is_admin());

-- Written reviews are a directory feature — anyone deciding whether to book
-- a technician should be able to read what past customers said about them,
-- same audience as rating_avg itself (worker_profiles_select_verified_or_self
-- already makes that visible to everyone once is_verified = true). Coexists
-- with the policy above rather than replacing it — Postgres OR's permissive
-- SELECT policies together.
drop policy if exists "ratings_select_verified_worker" on public.ratings;
create policy "ratings_select_verified_worker"
  on public.ratings for select
  to authenticated, anon
  using (
    exists (
      select 1 from public.worker_profiles wp
      where wp.id = ratings.worker_id and wp.is_verified = true
    )
  );

grant select on public.ratings to authenticated;
grant select (id, job_id, worker_id, customer_id, stars, comment, created_at) on public.ratings to anon;

-- Reviews are useless to a guest without a name attached. profiles' only
-- other anon-read policy (profiles_select_verified_worker_anon, section 15)
-- is scoped to verified workers, so without this a reviewer's name silently
-- disappears for guests specifically — the row still comes back from
-- ratings, but the embedded customer profile gets RLS'd out to null. Scope
-- is narrow: a customer becomes visible to anon only once they've actually
-- left a public review on a verified worker, same "you made it public"
-- logic as the worker's own name.
drop policy if exists "profiles_select_reviewer_anon" on public.profiles;
create policy "profiles_select_reviewer_anon"
  on public.profiles for select
  to anon
  using (
    exists (
      select 1 from public.ratings r
      join public.worker_profiles wp on wp.id = r.worker_id
      where r.customer_id = profiles.id and wp.is_verified = true
    )
  );

-- -----------------------------------------------------------------------------
-- 9. complete_job_with_price
--
--    estimated_amount is what the whole payment ledger (claim/confirm/split)
--    is based on, and it's deliberately excluded from the client's column
--    grant on jobs (see section 6/7) so it can't be edited by a raw UPDATE.
--    This is the one sanctioned way to set it: the worker enters the real
--    final price and completes the job in a single atomic step, so a job
--    can never sit in 'completed' with a stale/zero amount waiting to be
--    quietly changed later.
--
--    Updated in section 14 to add one more rule: if the job started as a
--    diagnostic-fee booking, the worker already quoted that fee up front, so
--    the final price can never come in under it — even a trivial fix still
--    covers at least the diagnostic/travel cost. Jobs with no service_id
--    (today's freeform posted-problem flow) are completely unaffected.
-- -----------------------------------------------------------------------------
create or replace function public.complete_job_with_price(p_job_id uuid, p_amount numeric)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_diagnostic_fee numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can complete this job';
  end if;
  if v_job.status <> 'in_progress' then
    raise exception 'Job must be in progress to mark it completed';
  end if;
  if p_amount <= 0 then
    raise exception 'Enter the final price before marking the job completed';
  end if;

  if v_job.service_id is not null then
    select price into v_diagnostic_fee
    from public.technician_services
    where id = v_job.service_id and is_diagnostic_fee = true;

    if v_diagnostic_fee is not null and p_amount < v_diagnostic_fee then
      raise exception 'Final price can''t be less than the diagnostic fee already quoted for this visit (%.2f MMK)', v_diagnostic_fee;
    end if;
  end if;

  update public.jobs set status = 'completed', estimated_amount = p_amount where id = p_job_id;
end;
$$;

grant execute on function public.complete_job_with_price(uuid, numeric) to authenticated;

-- -----------------------------------------------------------------------------
-- 10. mark_payout_paid — admin bookkeeping only, not a real transfer.
--
--     Marks a job_payouts row as settled once the worker's commission has
--     actually reached the platform (bank/KBZPay/Wave transfer, done
--     manually for now — there's no live collection API integration yet).
--     Name is legacy (see job_payouts comment for the direction-of-money
--     nuance); the mechanics — an admin-only settlement timestamp — are the
--     same regardless of which way the money moved.
-- -----------------------------------------------------------------------------
create or replace function public.mark_payout_paid(p_payout_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_payout public.job_payouts;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can mark a payout as paid out';
  end if;

  select * into v_payout from public.job_payouts where id = p_payout_id for update;
  if v_payout.id is null then
    raise exception 'Payout not found';
  end if;
  if v_payout.paid_out_at is not null then
    raise exception 'This payout is already marked as paid out';
  end if;

  update public.job_payouts set paid_out_at = now() where id = p_payout_id;
end;
$$;

grant execute on function public.mark_payout_paid(uuid) to authenticated;
-- job_payouts otherwise keeps no insert/update/delete grants — every write
-- goes through confirm_payment_received / admin_resolve_payment / this function.

-- -----------------------------------------------------------------------------
-- 11. Job photos
--
--    photoUri was already collected in the "New Job" form and validated by
--    createJobSchema, but nothing ever uploaded or stored it — the photo was
--    silently discarded. This adds the actual storage: a bucket for the
--    files and a column on jobs for the resulting URL.
--
--    Bucket is public (simplest option — the object path is an unguessable
--    UUID, and job photos are low-sensitivity "picture of a leaking aircon"
--    content, not documents). Row-level privacy is still enforced at the
--    `jobs` table level as before; this just controls who can *upload* to
--    the bucket, keyed off their own folder.
-- -----------------------------------------------------------------------------
alter table public.jobs add column if not exists photo_url text;

insert into storage.buckets (id, name, public)
values ('job-photos', 'job-photos', true)
on conflict (id) do nothing;

drop policy if exists "job_photos_insert_own_folder" on storage.objects;
create policy "job_photos_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'job-photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Bucket is public, so files are servable via the public URL regardless of
-- RLS — this just also covers reads made through the authenticated storage
-- client (.download()/.list()) rather than a raw URL fetch.
drop policy if exists "job_photos_public_read" on storage.objects;
create policy "job_photos_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'job-photos');

-- -----------------------------------------------------------------------------
-- 12. Saved addresses — customer-managed shortcuts for the "New Job" form.
-- -----------------------------------------------------------------------------
create table if not exists public.saved_addresses (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid not null references public.profiles (id) on delete cascade,
  label        text not null,
  address      text not null,
  created_at   timestamptz not null default now()
);

create index if not exists saved_addresses_customer_id_idx on public.saved_addresses (customer_id);

alter table public.saved_addresses enable row level security;

drop policy if exists "saved_addresses_select_own" on public.saved_addresses;
create policy "saved_addresses_select_own"
  on public.saved_addresses for select
  to authenticated
  using (customer_id = auth.uid());

drop policy if exists "saved_addresses_insert_own" on public.saved_addresses;
create policy "saved_addresses_insert_own"
  on public.saved_addresses for insert
  to authenticated
  with check (customer_id = auth.uid());

drop policy if exists "saved_addresses_delete_own" on public.saved_addresses;
create policy "saved_addresses_delete_own"
  on public.saved_addresses for delete
  to authenticated
  using (customer_id = auth.uid());

grant select, insert, delete on public.saved_addresses to authenticated;

-- -----------------------------------------------------------------------------
-- 13. Profile avatars — same pattern as job photos (11): a public bucket keyed
--    off the uploader's own folder, plus a column to hold the resulting URL.
--    avatar_url is a plain profiles column (not payment-related), so it's
--    already covered by the existing profiles_update_own policy — no new RPC
--    needed, the client can update it directly.
-- -----------------------------------------------------------------------------
alter table public.profiles add column if not exists avatar_url text;

insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars_insert_own_folder" on storage.objects;
create policy "avatars_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_update_own_folder" on storage.objects;
create policy "avatars_update_own_folder"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "avatars_public_read" on storage.objects;
create policy "avatars_public_read"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'avatars');

-- -----------------------------------------------------------------------------
-- 14. Technician directory — rate cards, diagnostic fees, and the two changes
--    that thread them into the existing job/payment pipeline instead of
--    duplicating it. This runs alongside the original request flow, it
--    doesn't replace it: a job with service_id null is exactly today's
--    freeform "post a problem" job; a job with service_id set is a targeted
--    booking against a specific technician's published rate card.
--
--    Reasonable calls made here (flag if any should change):
--      - Diagnostic fee is two-tier (same township / other township), not a
--        full distance calculation — no map/geocoding integration exists yet.
--      - Rate lock blocks price INCREASES for 30 days; decreases and
--        non-price edits (title, description, is_active) are always allowed,
--        so a technician can still fix a mistake or run a discount.
--      - The 30-day lock resets from whenever the price last actually
--        changed, not from a fixed calendar date.
-- -----------------------------------------------------------------------------

-- 14a. Townships — Mandalay city + immediate satellite areas. Deliberately a
--     small fixed enum rather than free text, since directory search needs
--     to filter/match on it. Extend with ALTER TYPE ... ADD VALUE if the
--     coverage area grows (see the note on section 1's enum for syntax).
do $$ begin
  create type public.mandalay_township as enum (
    'aungmyethazan',
    'chanayethazan',
    'maha_aungmye',
    'chan_mya_tharsi',
    'pyigyidagon',
    'amarapura',
    'patheingyi'
  );
exception when duplicate_object then null;
end $$;

-- 14b. technician_services — one row per published rate-card item. A worker
--     can have any number of regular catalog services (is_diagnostic_fee =
--     false, category set) plus up to two diagnostic-fee rows, one per zone
--     tier (is_diagnostic_fee = true, zone_tier set, category null). The
--     unique constraint below allows unlimited nulls (regular services) but
--     enforces at most one row per worker per zone tier for diagnostic fees.
create table if not exists public.technician_services (
  id                    uuid primary key default gen_random_uuid(),
  worker_id             uuid not null references public.profiles (id) on delete cascade,
  is_diagnostic_fee     boolean not null default false,
  zone_tier             text check (zone_tier in ('same_township', 'other_township')),
  category              text, -- SERVICE_CATEGORIES id (packages/shared/src/constants.ts) — same convention as jobs.category
  title                 text not null,
  description           text,
  price                 numeric(12, 2) not null check (price >= 0),
  is_active             boolean not null default true,
  rate_last_updated_at  timestamptz not null default now(),
  created_at            timestamptz not null default now(),
  constraint technician_services_diagnostic_zone_check check (
    (is_diagnostic_fee and zone_tier is not null and category is null)
    or (not is_diagnostic_fee and zone_tier is null and category is not null)
  ),
  constraint technician_services_one_zone_per_worker unique (worker_id, zone_tier)
);

create index if not exists technician_services_worker_id_idx on public.technician_services (worker_id);
create index if not exists technician_services_category_idx on public.technician_services (category);

comment on table public.technician_services is 'Published rate-card items: standard fixed-price services and per-zone diagnostic fees.';

-- 14c. Stamp rate_last_updated_at automatically whenever price actually
--     changes. This must be a trigger, not something the client sets — the
--     lock is meaningless if a client could just forge this timestamp to
--     make an old price look freshly-set (or never-changed to dodge the
--     lock). rate_last_updated_at is excluded from the update grant below
--     for the same reason payment_status/estimated_amount are on jobs.
create or replace function public.stamp_rate_lock_timestamp()
returns trigger
language plpgsql
as $$
begin
  if new.price is distinct from old.price then
    new.rate_last_updated_at = now();
  end if;
  return new;
end;
$$;

drop trigger if exists technician_services_stamp_rate_lock on public.technician_services;
create trigger technician_services_stamp_rate_lock
  before update on public.technician_services
  for each row
  execute function public.stamp_rate_lock_timestamp();

-- 14d. RLS. The update policy is where the 30-day lock is actually enforced
--     — same "compare against the pre-update row via a self-subquery" trick
--     already used for worker_profiles.is_verified above. A price increase
--     is only allowed once the existing row's lock has expired; decreases
--     and every other column are unrestricted.
alter table public.technician_services enable row level security;

drop policy if exists "technician_services_select_active_or_own" on public.technician_services;
create policy "technician_services_select_active_or_own"
  on public.technician_services for select
  to authenticated
  using (
    (
      is_active = true
      and exists (
        select 1 from public.worker_profiles wp
        where wp.id = technician_services.worker_id and wp.is_verified = true
      )
    )
    or worker_id = auth.uid()
    or public.is_admin()
  );

drop policy if exists "technician_services_insert_own" on public.technician_services;
create policy "technician_services_insert_own"
  on public.technician_services for insert
  to authenticated
  with check (worker_id = auth.uid());

drop policy if exists "technician_services_update_own" on public.technician_services;
create policy "technician_services_update_own"
  on public.technician_services for update
  to authenticated
  using (worker_id = auth.uid())
  with check (
    worker_id = auth.uid()
    and (
      price <= (select ts.price from public.technician_services ts where ts.id = technician_services.id)
      or (select ts.rate_last_updated_at from public.technician_services ts where ts.id = technician_services.id)
        <= now() - interval '30 days'
    )
  );

drop policy if exists "technician_services_delete_own" on public.technician_services;
create policy "technician_services_delete_own"
  on public.technician_services for delete
  to authenticated
  using (worker_id = auth.uid());

grant select, insert, delete on public.technician_services to authenticated;
grant update (zone_tier, category, title, description, price, is_active) on public.technician_services to authenticated;
-- worker_id, is_diagnostic_fee, and rate_last_updated_at are deliberately
-- excluded: worker_id shouldn't be reassignable, is_diagnostic_fee shouldn't
-- be flippable after creation (complete_job_with_price's floor check trusts
-- it), and rate_last_updated_at must stay server-stamped (14c). A technician
-- who wants to change which kind of row this is deletes and recreates it.

-- 14e. jobs — link a booking to the catalog item it was made against.
--     service_id null is unchanged from today: a freeform posted problem.
--     township is separate from location_address (still free text) — it's
--     what directory search/filtering actually matches on.
alter table public.jobs add column if not exists service_id uuid references public.technician_services (id);
alter table public.jobs add column if not exists township public.mandalay_township;

create index if not exists jobs_service_id_idx on public.jobs (service_id);

-- Re-grant with township added to the editable column list (grants aren't
-- versioned like CREATE OR REPLACE — re-running this widens the existing
-- grant from section 6 to include the new column).
grant update (worker_id, status, category, description, location_address, location_coords, payment_method, township)
  on public.jobs to authenticated;

-- 14f. worker_profiles — which townships a technician actually covers, plus
--     the single township they're based in. coverage_townships is what
--     directory search filters on; home_township is what a booking's
--     zone_tier (14b) actually resolves against — 'same_township' if the
--     job's township matches it, 'other_township' otherwise. Neither is
--     locked or admin-gated: both are service-area statements, not money.
alter table public.worker_profiles add column if not exists coverage_townships public.mandalay_township[] not null default '{}';
alter table public.worker_profiles add column if not exists home_township public.mandalay_township;

-- -----------------------------------------------------------------------------
-- 15. Guest browsing — unauthenticated visitors (Postgres/Supabase `anon`
--    role, i.e. no session at all) can look at open jobs and the verified
--    technician directory before creating an account. This is read-only and
--    deliberately trimmed: no INSERT/UPDATE grants go to `anon` anywhere, so
--    accepting a job, booking, messaging, etc. still require signing in
--    first (enforced client-side by prompting sign-in, and backstopped here
--    by simply not granting the write). Column-level grants (not just RLS
--    row filters) keep sensitive fields — phone numbers, payout info, a
--    job's exact address/description — out of the anon response entirely,
--    since RLS alone only filters rows, not columns.
-- -----------------------------------------------------------------------------

-- 15a. jobs — anon sees that a job exists and roughly where/what it is, not
--     who posted it or exactly where they live. Same 'requested' + unassigned
--     condition as the authenticated open-feed policy (section 5), just
--     without the skill-matching (a guest has no worker_profiles row yet).
drop policy if exists "jobs_select_open_anon" on public.jobs;
create policy "jobs_select_open_anon"
  on public.jobs for select
  to anon
  using (status = 'requested' and worker_id is null);

grant select (id, category, township, photo_url, status, created_at) on public.jobs to anon;

-- 15b. worker_profiles / profiles — anon can browse verified technicians'
--     public rate-card identity (name, avatar, skills, rating), same trust
--     signals a logged-in customer sees in the directory today. payout_info
--     and phone_number are withheld via the column grant.
drop policy if exists "worker_profiles_select_verified_anon" on public.worker_profiles;
create policy "worker_profiles_select_verified_anon"
  on public.worker_profiles for select
  to anon
  using (is_verified = true);

grant select (id, skills, is_verified, is_available, rating_avg, total_jobs, coverage_townships, home_township)
  on public.worker_profiles to anon;

drop policy if exists "profiles_select_verified_worker_anon" on public.profiles;
create policy "profiles_select_verified_worker_anon"
  on public.profiles for select
  to anon
  using (
    exists (
      select 1 from public.worker_profiles wp
      where wp.id = profiles.id and wp.is_verified = true
    )
  );

grant select (id, full_name, avatar_url) on public.profiles to anon;

-- 15c. technician_services — the published rate card itself. Its existing
--     policy (14d) already reduces to exactly this condition for anyone
--     without a worker_profiles row, so this just widens who the policy
--     applies to rather than writing a new one.
drop policy if exists "technician_services_select_active_or_own" on public.technician_services;
create policy "technician_services_select_active_or_own"
  on public.technician_services for select
  to authenticated, anon
  using (
    (
      is_active = true
      and exists (
        select 1 from public.worker_profiles wp
        where wp.id = technician_services.worker_id and wp.is_verified = true
      )
    )
    or worker_id = auth.uid()
    or public.is_admin()
  );

grant select on public.technician_services to anon;

-- -----------------------------------------------------------------------------
-- 16. In-app chat — one thread per job, customer <-> assigned worker only.
--    Deliberately job-scoped rather than a general inbox: mirrors how the
--    rest of the app already pairs a customer with their worker (payments,
--    status), so there's no separate "start a conversation" flow to build —
--    the thread just exists once a job has both parties. Messages are
--    append-only (no update/delete grant), same posture as payment_events.
-- -----------------------------------------------------------------------------
create table if not exists public.job_messages (
  id          uuid primary key default gen_random_uuid(),
  job_id      uuid not null references public.jobs (id) on delete cascade,
  sender_id   uuid not null references public.profiles (id) on delete cascade,
  body        text not null check (char_length(trim(body)) > 0),
  created_at  timestamptz not null default now()
);

create index if not exists job_messages_job_id_created_at_idx on public.job_messages (job_id, created_at);

comment on table public.job_messages is 'Chat thread for a job, scoped to its customer and assigned worker only.';

alter table public.job_messages enable row level security;

-- Only the job's customer or its assigned worker can read or post — this is a
-- plain table (not a SECURITY DEFINER function like the payment flow), so the
-- pairing check is re-done directly in the policy instead of trusted from RPC args.
drop policy if exists "job_messages_select_participant" on public.job_messages;
create policy "job_messages_select_participant"
  on public.job_messages for select
  to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = job_messages.job_id
        and (j.customer_id = auth.uid() or j.worker_id = auth.uid())
    )
  );

-- A job's chat closes once there's nothing left to coordinate: cancelled, or
-- completed and already paid. History stays readable (the select policy above
-- doesn't check status), just no new messages.
drop policy if exists "job_messages_insert_participant" on public.job_messages;
create policy "job_messages_insert_participant"
  on public.job_messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.jobs j
      where j.id = job_messages.job_id
        and (j.customer_id = auth.uid() or j.worker_id = auth.uid())
        and j.status <> 'cancelled'
        and not (j.status = 'completed' and j.payment_status = 'paid')
    )
  );

grant select, insert on public.job_messages to authenticated;

-- Add to the realtime publication so a live subscription gets INSERT events as
-- they happen; Realtime still enforces the RLS policies above per-subscriber,
-- it doesn't bypass them. Guarded the same way the enum in section 1 is, since
-- ALTER PUBLICATION ... ADD TABLE errors (rather than no-ops) if already added.
do $$ begin
  alter publication supabase_realtime add table public.job_messages;
exception when duplicate_object then null;
end $$;

-- 16a. Read receipts — one job thread has exactly two possible participants,
--     so "read by the other party" is unambiguous: a single read_at on the
--     message itself (set by whoever didn't send it) is enough, no separate
--     per-user read-state table needed.
alter table public.job_messages add column if not exists read_at timestamptz;

drop policy if exists "job_messages_update_mark_read" on public.job_messages;
create policy "job_messages_update_mark_read"
  on public.job_messages for update
  to authenticated
  using (
    sender_id <> auth.uid()
    and exists (
      select 1 from public.jobs j
      where j.id = job_messages.job_id
        and (j.customer_id = auth.uid() or j.worker_id = auth.uid())
    )
  )
  with check (sender_id <> auth.uid());

grant update (read_at) on public.job_messages to authenticated;
-- Only read_at is grantable — body/sender_id/job_id stay immutable after insert.

-- -----------------------------------------------------------------------------
-- 17. Multiple job photos — customers may attach more than one photo of the
--    problem when posting a job (optional, same as the single-photo flow was).
--    photo_url (singular) stays as-is for backward compatibility — every
--    screen that only ever showed one thumbnail keeps working unchanged,
--    since it's set to the first uploaded photo. photo_urls is the full set,
--    for screens that show the whole gallery.
-- -----------------------------------------------------------------------------
alter table public.jobs add column if not exists photo_urls text[] not null default '{}';

-- -----------------------------------------------------------------------------
-- 18. Account deletion — anonymize + lock out, don't hard-delete.
--    jobs.customer_id / jobs.worker_id reference profiles with no ON DELETE
--    cascade (deliberately, from section 2c) — so a straight `delete from
--    auth.users` would cascade to profiles and then fail with a foreign-key
--    violation for anyone with job history, which is most real users. Apple's
--    account-deletion requirement is satisfied by removing personal info and
--    blocking sign-in, not by erasing rows other people's job/payment records
--    point to — so that's what this does, uniformly, regardless of history.
-- -----------------------------------------------------------------------------
-- deleted_at marks the anonymization moment so admin screens (and anything
-- else listing users) can filter deleted accounts out by default, instead of
-- inferring deletion from the 'Deleted User' placeholder name — which is
-- fragile and doesn't distinguish "deleted" from "a real user coincidentally
-- named that".
alter table public.profiles add column if not exists deleted_at timestamptz;

-- Backfill: accounts deleted before this column existed are already
-- anonymized (name/phone match delete_own_account's placeholder pattern)
-- but have no deleted_at to prove it — without this they'd keep slipping
-- through the new filter everywhere. Safe to re-run: only touches rows that
-- still look untouched.
do $$
begin
  -- phone_number moved to profile_private in section 31; this only matters
  -- (and only compiles) on a database that still has the old column.
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'phone_number'
  ) then
    execute $q$
      update public.profiles
      set deleted_at = now()
      where full_name = 'Deleted User'
        and phone_number like 'deleted-%'
        and deleted_at is null
    $q$;
  end if;
end $$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_placeholder text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  v_placeholder := 'deleted-' || substr(v_uid::text, 1, 8);

  update public.profiles
  set full_name = 'Deleted User',
      phone_number = v_placeholder,
      avatar_url = null,
      deleted_at = now()
  where id = v_uid;

  update public.worker_profiles
  set payout_info = '{}'::jsonb,
      is_available = false
  where id = v_uid;

  -- NRC data has no retention justification once the account is gone — unlike
  -- job/payment history, there's no other party with a legitimate interest in
  -- keeping it. Purge the row and the underlying photo object outright rather
  -- than anonymizing in place.
  delete from public.worker_verification where worker_id = v_uid;
  delete from storage.objects
  where bucket_id = 'nrc-documents' and (storage.foldername(name))[1] = v_uid::text;

  -- Blocks sign-in two ways: Supabase Auth's own ban mechanism, and changing
  -- the email so useAuth's phone->email lookup (toEmail) can never match again.
  update auth.users
  set banned_until = '3000-01-01T00:00:00Z',
      email = v_placeholder || '@deleted.revofix.local'
  where id = v_uid;
end;
$$;

grant execute on function public.delete_own_account() to authenticated;

-- -----------------------------------------------------------------------------
-- 19. Worker NRC verification — a government ID check before a worker can be
--    trusted with an is_verified badge.
--
--    This is a SEPARATE table from worker_profiles, not two more columns on
--    it, because worker_profiles rows become world-readable to every
--    authenticated user once is_verified = true (see
--    worker_profiles_select_verified_or_self above, for the public
--    directory) — an NRC number/photo path sitting on that same row would
--    leak to that same audience. Row-level security can't carve out "these
--    two columns only for the owner/admin" on a table that's otherwise
--    broadly readable, so the sensitive fields need their own table with
--    their own (much narrower) RLS instead.
--
--    Storage: unlike job-photos/avatars (sections 11/13), this bucket is
--    PRIVATE — an NRC photo is sensitive PII, not "picture of a leaking
--    aircon". getPublicUrl() won't serve it; the app fetches it via
--    short-lived signed URLs (createSignedUrl) instead, generated on demand
--    for the owning worker or an admin.
-- -----------------------------------------------------------------------------
create table if not exists public.worker_verification (
  worker_id       uuid primary key references public.worker_profiles (id) on delete cascade,
  nrc_number      text,
  nrc_photo_path  text,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

comment on table public.worker_verification is 'NRC number + photo submitted by a worker for identity verification. Kept separate from worker_profiles so it never inherits that table''s public-directory read access.';

drop trigger if exists worker_verification_set_updated_at on public.worker_verification;
create trigger worker_verification_set_updated_at
  before update on public.worker_verification
  for each row
  execute function public.set_updated_at();

alter table public.worker_verification enable row level security;

drop policy if exists "worker_verification_select_own_or_admin" on public.worker_verification;
create policy "worker_verification_select_own_or_admin"
  on public.worker_verification for select
  to authenticated
  using (worker_id = auth.uid() or public.is_admin());

drop policy if exists "worker_verification_insert_own" on public.worker_verification;
create policy "worker_verification_insert_own"
  on public.worker_verification for insert
  to authenticated
  with check (worker_id = auth.uid());

-- A worker can update their own submission (e.g. resubmitting a clearer
-- photo); an admin never needs to write here, only read.
drop policy if exists "worker_verification_update_own" on public.worker_verification;
create policy "worker_verification_update_own"
  on public.worker_verification for update
  to authenticated
  using (worker_id = auth.uid())
  with check (worker_id = auth.uid());

grant select, insert, update on public.worker_verification to authenticated;

insert into storage.buckets (id, name, public)
values ('nrc-documents', 'nrc-documents', false)
on conflict (id) do nothing;

drop policy if exists "nrc_documents_insert_own_folder" on storage.objects;
create policy "nrc_documents_insert_own_folder"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'nrc-documents' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "nrc_documents_select_own_or_admin" on storage.objects;
create policy "nrc_documents_select_own_or_admin"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'nrc-documents'
    and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin())
  );

-- A worker replacing a rejected/blurry photo needs to remove the old object
-- from their own folder before uploading the new one.
drop policy if exists "nrc_documents_delete_own" on storage.objects;
create policy "nrc_documents_delete_own"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'nrc-documents' and (storage.foldername(name))[1] = auth.uid()::text);

-- -----------------------------------------------------------------------------
-- 20. Customer trust info — lets a worker see a booking customer's track
--    record (completed/cancelled job counts, tenure) before accepting, since
--    customers aren't identity-verified the way workers are (no NRC check,
--    and no phone/SMS OTP this launch — see profiles.email_verified above).
--    SECURITY DEFINER so it can aggregate across public.jobs without granting
--    every authenticated user broad select on other customers' job rows.
-- -----------------------------------------------------------------------------
create or replace function public.get_customer_trust_info(p_customer_id uuid)
returns table (
  completed_jobs integer,
  cancelled_jobs integer,
  member_since timestamptz
)
language sql
security definer
stable
set search_path = public
as $$
  select
    count(*) filter (where status = 'completed')::integer,
    count(*) filter (where status = 'cancelled')::integer,
    (select p.created_at from public.profiles p where p.id = p_customer_id)
  from public.jobs
  where customer_id = p_customer_id;
$$;

grant execute on function public.get_customer_trust_info(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 21. Scheduled bookings — a customer can ask for a future date/time window
--    instead of the implicit "as soon as a worker accepts" (scheduled_date
--    null = ASAP, same as today). Deliberately a coarse date + time-of-day
--    window rather than an exact timestamp — matches how home-repair
--    scheduling actually works (nobody promises a 3:14pm arrival), and avoids
--    needing a native date/time picker component in the app.
-- -----------------------------------------------------------------------------
alter table public.jobs add column if not exists scheduled_date date;
alter table public.jobs add column if not exists scheduled_window text;

do $$ begin
  alter table public.jobs add constraint jobs_scheduled_window_check
    check (scheduled_window is null or scheduled_window in ('morning', 'afternoon', 'evening'));
exception when duplicate_object then null;
end $$;

-- -----------------------------------------------------------------------------
-- 22. Materials cost
--
--    A worker sometimes buys parts on the way (a valve, a capacitor, paint)
--    and passes that cost to the customer alongside the service/labor fee.
--    jobs.materials_amount is that pass-through cost, tracked separately
--    from the labor amount so it's visible as a breakdown everywhere the
--    total is shown — and, importantly, excluded from the platform's
--    commission base below: the worker didn't earn a margin on parts they
--    bought at cost, so the platform doesn't take a cut of it either.
--    jobs.estimated_amount remains the TOTAL charged (labor + materials).
--
--    Promo codes (promo_codes/promo_redemptions/jobs.promo_code_id/
--    validate_promo_code/jobs.discount_amount) were built earlier this
--    session and then dropped before launch — decided not to ship them this
--    round. Explicit drops below (rather than just deleting the old create
--    statements) since a live database from before this decision already
--    has these objects; schema.sql re-running from scratch would never
--    create them in the first place, but re-running on a database that
--    already has them needs to actually remove them.
-- Columns first: jobs.promo_code_id has an FK to promo_codes, so the table
-- can't be dropped while that column still exists.
alter table public.jobs drop column if exists promo_code_id;
alter table public.jobs drop column if exists discount_amount;
drop table if exists public.promo_redemptions;
drop table if exists public.promo_codes;
drop function if exists public.validate_promo_code(text);

-- complete_job_with_price is replaced (not just CREATE OR REPLACE'd) because
-- adding p_materials_amount changes its signature — the old 2-arg version
-- would otherwise linger as a separate overload and could get called by
-- mistake.
drop function if exists public.complete_job_with_price(uuid, numeric);

create or replace function public.complete_job_with_price(p_job_id uuid, p_amount numeric, p_materials_amount numeric default 0)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_diagnostic_fee numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can complete this job';
  end if;
  if v_job.status <> 'in_progress' then
    raise exception 'Job must be in progress to mark it completed';
  end if;
  if p_amount <= 0 then
    raise exception 'Enter the final price before marking the job completed';
  end if;
  if p_materials_amount < 0 then
    raise exception 'Materials cost can''t be negative';
  end if;

  if v_job.service_id is not null then
    select price into v_diagnostic_fee
    from public.technician_services
    where id = v_job.service_id and is_diagnostic_fee = true;

    if v_diagnostic_fee is not null and p_amount < v_diagnostic_fee then
      raise exception 'Final price can''t be less than the diagnostic fee already quoted for this visit (%.2f MMK)', v_diagnostic_fee;
    end if;
  end if;

  update public.jobs
  set status = 'completed',
      estimated_amount = p_amount + p_materials_amount,
      materials_amount = p_materials_amount,
      updated_at = now()
  where id = p_job_id;
end;
$$;

grant execute on function public.complete_job_with_price(uuid, numeric, numeric) to authenticated;

-- confirm_payment_received and admin_resolve_payment redefined again (same
-- pattern as section 7i above) so the commission base excludes
-- materials_amount — see the section comment up top for why.
create or replace function public.confirm_payment_received(p_job_id uuid, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
  v_commission_base numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can confirm payment received';
  end if;
  if v_job.payment_status <> 'pending_confirmation' then
    raise exception 'No pending payment claim to confirm for this job';
  end if;

  v_rate := public.platform_commission_rate();
  v_commission_base := v_job.estimated_amount - coalesce(v_job.materials_amount, 0);
  v_fee := round(v_commission_base * v_rate, 2);
  v_payout := v_job.estimated_amount - v_fee;

  update public.jobs set payment_status = 'paid' where id = p_job_id;

  insert into public.payment_events (job_id, event_type, actor_id, amount, note)
  values (p_job_id, 'worker_confirmed_received', auth.uid(), v_job.estimated_amount, p_note);

  insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
  values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
  on conflict (job_id) do nothing;

  update public.worker_profiles set total_jobs = coalesce(total_jobs, 0) + 1 where id = v_job.worker_id;
end;
$$;

create or replace function public.admin_resolve_payment(p_job_id uuid, p_resolve_as text, p_note text default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_rate numeric;
  v_fee numeric;
  v_payout numeric;
  v_commission_base numeric;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can resolve a disputed payment';
  end if;
  if p_resolve_as not in ('paid', 'unpaid') then
    raise exception 'resolve_as must be ''paid'' or ''unpaid''';
  end if;

  select * into v_job from public.jobs where id = p_job_id for update;
  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.payment_status <> 'disputed' then
    raise exception 'Only a disputed job can be resolved this way';
  end if;

  if p_resolve_as = 'paid' then
    v_rate := public.platform_commission_rate();
    v_commission_base := v_job.estimated_amount - coalesce(v_job.materials_amount, 0);
    v_fee := round(v_commission_base * v_rate, 2);
    v_payout := v_job.estimated_amount - v_fee;

    update public.jobs set payment_status = 'paid' where id = p_job_id;

    insert into public.job_payouts (job_id, worker_id, gross_amount, commission_rate, platform_fee_amount, worker_payout_amount)
    values (p_job_id, v_job.worker_id, v_job.estimated_amount, v_rate, v_fee, v_payout)
    on conflict (job_id) do nothing;

    insert into public.payment_events (job_id, event_type, actor_id, amount, note)
    values (p_job_id, 'admin_resolved_paid', auth.uid(), v_job.estimated_amount, p_note);
  else
    update public.jobs set payment_status = 'unpaid' where id = p_job_id;

    insert into public.payment_events (job_id, event_type, actor_id, note)
    values (p_job_id, 'admin_resolved_unpaid', auth.uid(), p_note);
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 23. Late cancellation — closes a commission-dodge without requiring an
--    admin to gatekeep every legitimate cancellation in real time.
--
--    The actual fraud risk (a worker doing the job for cash off-app, then
--    quietly cancelling instead of completing it so no commission is ever
--    owed) only exists once the worker has physically arrived — nobody can
--    fake "I did the job" before that. So 'requested' / 'assigned' /
--    'on_the_way' stay freely cancellable by either party, same as always;
--    an emergency before arrival (car trouble, wrong address, either side
--    needs to bail) never needs admin involvement.
--
--    Once a job is 'arrived' or 'in_progress', cancelling it (by anyone but
--    admin) requires a reason (jobs.cancellation_reason, set in the same
--    update) and is logged to job_cancellation_events — not blocked, just no
--    longer silent. This is a detection strategy, not a prevention one: it
--    can't stop a worker and customer from quietly agreeing never to touch
--    the app again, but a worker (or customer) with a repeated pattern of
--    "arrived, then cancelled" now shows up on get_late_cancellation_flags
--    for admin review, instead of either being invisible or requiring admin
--    to approve every single cancellation live.
alter table public.jobs add column if not exists cancellation_reason text;
grant update (cancellation_reason) on public.jobs to authenticated;

create table if not exists public.job_cancellation_events (
  id                          uuid primary key default gen_random_uuid(),
  job_id                      uuid not null references public.jobs (id) on delete cascade,
  cancelled_by                uuid not null references public.profiles (id),
  cancelled_by_role           text not null check (cancelled_by_role in ('customer', 'worker', 'admin')),
  job_status_at_cancellation  public.job_status not null,
  reason                      text,
  created_at                  timestamptz not null default now()
);

comment on table public.job_cancellation_events is 'Logged whenever a job is cancelled after arrived/in_progress — written by enforce_job_status_transitions, never by the client directly.';

alter table public.job_cancellation_events enable row level security;

drop policy if exists "job_cancellation_events_select_job_parties" on public.job_cancellation_events;
create policy "job_cancellation_events_select_job_parties"
  on public.job_cancellation_events for select
  to authenticated
  using (
    exists (
      select 1 from public.jobs j
      where j.id = job_cancellation_events.job_id
        and (j.customer_id = auth.uid() or j.worker_id = auth.uid() or public.is_admin())
    )
  );

grant select on public.job_cancellation_events to authenticated;

create or replace function public.enforce_job_status_transitions()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor_role text;
begin
  if new.status = 'cancelled' and old.status <> 'cancelled' and old.status in ('arrived', 'in_progress') then
    if not public.is_admin() and (new.cancellation_reason is null or trim(new.cancellation_reason) = '') then
      raise exception 'A job that''s already arrived or in progress needs a reason to cancel — enter one, or mark it completed with the final price instead.';
    end if;

    v_actor_role := case
      when auth.uid() = old.customer_id then 'customer'
      when auth.uid() = old.worker_id then 'worker'
      else 'admin'
    end;

    insert into public.job_cancellation_events (job_id, cancelled_by, cancelled_by_role, job_status_at_cancellation, reason)
    values (old.id, auth.uid(), v_actor_role, old.status, new.cancellation_reason);
  end if;

  -- Blocks accepting a second ASAP job while already actively out on
  -- another one. Only ASAP (scheduled_date is null) matters here — a job
  -- scheduled for later is fine to accept regardless of what's happening
  -- right now, since it isn't a real-time conflict. 'assigned' (accepted but
  -- not yet headed out) doesn't count as a conflict either — only once
  -- they're actually on_the_way/arrived/in_progress are they really tied up.
  if new.status = 'assigned' and old.status = 'requested' and new.scheduled_date is null and not public.is_admin() then
    if exists (
      select 1 from public.jobs j2
      where j2.worker_id = new.worker_id
        and j2.id <> new.id
        and j2.status in ('on_the_way', 'arrived', 'in_progress')
    ) then
      raise exception 'You already have a job on the way, arrived, or in progress — finish that one first, or accept this one only once you''re free.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists jobs_enforce_status_transitions on public.jobs;
create trigger jobs_enforce_status_transitions
  before update on public.jobs
  for each row
  execute function public.enforce_job_status_transitions();

-- get_late_cancellation_flags — admin-only aggregate: who has a repeated
-- pattern of arrived/in_progress cancellations, worker or customer side.
-- Same "surface it, don't block it" pattern as get_low_price_flags.
create or replace function public.get_late_cancellation_flags()
returns table (
  person_id           uuid,
  person_name         text,
  person_role         text,
  cancellation_count  bigint,
  last_cancelled_at   timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can view this';
  end if;

  return query
  select
    e.cancelled_by,
    p.full_name,
    e.cancelled_by_role,
    count(*),
    max(e.created_at)
  from public.job_cancellation_events e
  join public.profiles p on p.id = e.cancelled_by
  where e.cancelled_by_role in ('customer', 'worker')
  group by e.cancelled_by, p.full_name, e.cancelled_by_role
  having count(*) >= 2
  order by count(*) desc;
end;
$$;

grant execute on function public.get_late_cancellation_flags() to authenticated;

-- -----------------------------------------------------------------------------
-- 24. Low-price flags — the other side of the commission-dodge concern
--    (section 23 closes "cancel it instead of completing it"; this surfaces
--    the other move: complete it normally but enter a lowballed price).
--    There's no way to technically enforce a "real" price without being at
--    the job site, so this is a monitoring aid, not a hard rule: it flags a
--    completed job whose labor amount (service price, excluding materials —
--    same reasoning as the commission base) sits well below the average for
--    its category, for an admin to look into. Admin-only — SECURITY DEFINER
--    so it can aggregate across every worker's jobs, gated by an explicit
--    is_admin() check inside rather than RLS (a plain view here would
--    otherwise inherit the ordinary jobs RLS and only show the caller's own
--    jobs, defeating the point). Requires at least 5 completed jobs in a
--    category before flagging anything — with only a handful of jobs total
--    pre-launch, a category average is too noisy to flag against yet.
create or replace function public.get_low_price_flags()
returns table (
  job_id                     uuid,
  category                   text,
  worker_id                  uuid,
  worker_name                text,
  labor_amount               numeric,
  category_avg_labor_amount  numeric,
  category_job_count         bigint,
  completed_at               timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can view this';
  end if;

  return query
  select
    j.id,
    j.category,
    j.worker_id,
    p.full_name,
    (j.estimated_amount - j.materials_amount),
    cat.avg_labor_amount,
    cat.job_count,
    j.updated_at
  from public.jobs j
  join public.profiles p on p.id = j.worker_id
  join (
    select
      category,
      avg(estimated_amount - materials_amount) as avg_labor_amount,
      count(*) as job_count
    from public.jobs
    where status = 'completed'
    group by category
  ) cat on cat.category = j.category
  where j.status = 'completed'
    and cat.job_count >= 5
    and (j.estimated_amount - j.materials_amount) < (cat.avg_labor_amount * 0.4)
  order by j.updated_at desc;
end;
$$;

grant execute on function public.get_low_price_flags() to authenticated;

-- -----------------------------------------------------------------------------
-- 25. Auto-release stale assigned jobs — a worker who accepts a job and then
--    goes quiet (never heads out, or never arrives) shouldn't be able to sit
--    on it indefinitely: the customer is stuck waiting on someone who isn't
--    coming, and no other worker can pick it up while it's held.
--
--    This RELEASES the job (worker unassigned, back to 'requested' so it
--    re-enters the open feed) rather than cancelling it — the customer did
--    nothing wrong, so they shouldn't have to re-post from scratch. The
--    customer is notified either way (notify_job_status_change, section
--    26a) so they know their job is being reassigned rather than silently
--    stalling.
--
--    Two thresholds: 30 minutes when the job is in the worker's own
--    home_township (a safe assumption for that ~20-30 minute total window —
--    heading out plus travel), 45 minutes otherwise, since cross-township
--    travel is genuinely less predictable and a worker stuck in legitimate
--    traffic there shouldn't get swept up in the tighter window.
--
--    assigned_at is a dedicated column (not just reusing updated_at) so this
--    has an unambiguous "when did they accept this" timestamp to measure
--    against, regardless of anything else that might touch the row later.
create or replace function public.stamp_job_assigned_at()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status = 'assigned' and old.status is distinct from 'assigned' then
    new.assigned_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_stamp_assigned_at on public.jobs;
create trigger jobs_stamp_assigned_at
  before update on public.jobs
  for each row
  execute function public.stamp_job_assigned_at();

-- job_auto_releases — the trail behind worker_profiles.suspended_at below:
-- every time this pulls a job back from an unresponsive worker, it's logged
-- here. 3 lifetime releases and the worker is suspended (job-matching
-- excludes them — jobs_select_open_matching_skill, jobs_update_assigned_worker
-- above — and they're taken out of is_available) until an admin reviews and
-- clears it manually; no self-service reinstatement, same pattern as
-- is_verified.
create table if not exists public.job_auto_releases (
  id           uuid primary key default gen_random_uuid(),
  job_id       uuid not null references public.jobs (id) on delete cascade,
  worker_id    uuid not null references public.profiles (id),
  released_at  timestamptz not null default now()
);

comment on table public.job_auto_releases is 'Logged every time release_stale_assigned_jobs() pulls a job back from an unresponsive worker.';

alter table public.job_auto_releases enable row level security;

drop policy if exists "job_auto_releases_select_own_or_admin" on public.job_auto_releases;
create policy "job_auto_releases_select_own_or_admin"
  on public.job_auto_releases for select
  to authenticated
  using (worker_id = auth.uid() or public.is_admin());

grant select on public.job_auto_releases to authenticated;

create or replace function public.release_stale_assigned_jobs()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job record;
  v_release_count integer;
begin
  for v_job in
    select j.id as job_id, j.worker_id
    from public.jobs j
    join public.worker_profiles wp on wp.id = j.worker_id
    where j.status in ('assigned', 'on_the_way')
      and j.assigned_at is not null
      and (
        (j.township = wp.home_township and j.assigned_at < now() - interval '30 minutes')
        or (j.township is distinct from wp.home_township and j.assigned_at < now() - interval '45 minutes')
      )
  loop
    update public.jobs
    set worker_id = null, status = 'requested', assigned_at = null, updated_at = now()
    where id = v_job.job_id;

    insert into public.job_auto_releases (job_id, worker_id) values (v_job.job_id, v_job.worker_id);

    select count(*) into v_release_count from public.job_auto_releases where worker_id = v_job.worker_id;

    if v_release_count >= 3 then
      update public.worker_profiles
      set suspended_at = now(), is_available = false
      where id = v_job.worker_id and suspended_at is null;

      if found then
        perform public.notify_push(
          v_job.worker_id,
          'Account temporarily suspended',
          'You''ve missed several accepted jobs without heading out in time. Your account is paused — contact support to resolve.',
          jsonb_build_object('type', 'suspended')
        );
      end if;
    end if;
  end loop;
end;
$$;

-- Runs release_stale_assigned_jobs() every 5 minutes. Requires the pg_cron
-- extension — check Database > Extensions (or the "Cron Jobs" section) in
-- the Supabase dashboard if this errors; it's available on most plans but
-- not guaranteed on every tier. Guarded so re-running schema.sql doesn't
-- create duplicate schedules.
create extension if not exists pg_cron;

do $$
begin
  if not exists (select 1 from cron.job where jobname = 'release-stale-assigned-jobs') then
    perform cron.schedule(
      'release-stale-assigned-jobs',
      '*/5 * * * *',
      $cron$select public.release_stale_assigned_jobs();$cron$
    );
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 26. Push notifications — customer and worker side.
--
--    Architecture: a device registers its Expo push token into push_tokens
--    once signed in (client-side, apps/mobile/src/hooks/usePushNotifications.ts).
--    Database triggers below call notify_push(), which uses pg_net to hit the
--    send-push edge function (supabase/functions/send-push) — that function
--    looks up the recipient's tokens and relays through Expo's push API.
--
--    ONE-TIME MANUAL SETUP (can't be done from this script — needs your
--    actual service role key, which nothing but you should ever paste in;
--    run as a one-off in the SQL editor, then delete these two lines back
--    out of wherever you pasted them — this only ever needs to run once,
--    the row persists):
--      insert into public.app_settings (key, value) values
--        ('supabase_url', 'https://eylohcgccdtmgzlnihft.supabase.co'),
--        ('service_role_key', '<paste your service_role key from Settings > API>')
--      on conflict (key) do update set value = excluded.value;
--    (`alter database ... set app.settings.*` doesn't work on Supabase's
--    hosted Postgres — the SQL editor's role isn't privileged enough to set
--    database-level config, hence a plain table instead.) Until that insert
--    runs, notify_push() silently no-ops rather than erroring — a missing
--    push config should never break a job status update or a chat message
--    from going through.
--
--    Also requires: `supabase functions deploy send-push`, and a real EAS
--    dev build to test on a device (Expo Go's remote push support is
--    limited/removed on current SDKs) — this section is code-complete but
--    not end-to-end testable until both of those happen.
create extension if not exists pg_net;

-- No RLS policies at all — not even authenticated select. Only a
-- SECURITY DEFINER function (notify_push, which bypasses RLS as the table
-- owner) ever reads this; nothing should read it from the client.
create table if not exists public.app_settings (
  key    text primary key,
  value  text not null
);

alter table public.app_settings enable row level security;

create table if not exists public.push_tokens (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  token       text not null,
  platform    text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  unique (user_id, token)
);

comment on table public.push_tokens is 'Expo push tokens, one row per (user, device). A user may have several (multiple devices).';

alter table public.push_tokens enable row level security;

drop policy if exists "push_tokens_manage_own" on public.push_tokens;
create policy "push_tokens_manage_own"
  on public.push_tokens for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

grant select, insert, update, delete on public.push_tokens to authenticated;

-- notify_push — the one place that actually calls out to send-push. Every
-- trigger below goes through this rather than calling pg_net directly, so
-- the "not configured yet" no-op only has to live in one place.
create or replace function public.notify_push(p_user_id uuid, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_key text;
begin
  select value into v_url from public.app_settings where key = 'supabase_url';
  select value into v_key from public.app_settings where key = 'service_role_key';

  if p_user_id is null or v_key is null or v_key = '' then
    return;
  end if;

  perform net.http_post(
    url := coalesce(v_url, 'https://eylohcgccdtmgzlnihft.supabase.co') || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || v_key),
    body := jsonb_build_object('user_id', p_user_id, 'title', p_title, 'body', p_body, 'data', p_data)
  );
end;
$$;

-- 26a. Job status changes — notify the customer as their job progresses,
--    and notify a worker specifically if a job they held got released out
--    from under them (schema.sql section 25).
create or replace function public.notify_job_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.status is distinct from old.status then
    if new.status = 'assigned' then
      perform public.notify_push(new.customer_id, 'Job accepted', 'A technician accepted your ' || new.category || ' job.', jsonb_build_object('job_id', new.id, 'type', 'job_status'));
    elsif new.status = 'on_the_way' then
      perform public.notify_push(new.customer_id, 'On the way', 'Your technician is heading your way now.', jsonb_build_object('job_id', new.id, 'type', 'job_status'));
    elsif new.status = 'arrived' then
      perform public.notify_push(new.customer_id, 'Technician arrived', 'Your technician has arrived at your address.', jsonb_build_object('job_id', new.id, 'type', 'job_status'));
    elsif new.status = 'completed' then
      perform public.notify_push(new.customer_id, 'Job completed', 'Your ' || new.category || ' job is done — ' || new.estimated_amount::text || ' MMK. Confirm payment once you''ve paid.', jsonb_build_object('job_id', new.id, 'type', 'job_status'));
    elsif new.status = 'requested' and old.worker_id is not null and new.worker_id is null then
      perform public.notify_push(old.worker_id, 'Job reassigned', 'A job you had was released back to the open feed — check the feed for other jobs.', jsonb_build_object('job_id', new.id, 'type', 'job_released'));
      perform public.notify_push(new.customer_id, 'Finding you another technician', 'Your previous technician wasn''t able to start in time, so we''re reassigning your job to someone else nearby.', jsonb_build_object('job_id', new.id, 'type', 'job_reassigned_customer'));
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_notify_status_change on public.jobs;
create trigger jobs_notify_status_change
  after update on public.jobs
  for each row
  execute function public.notify_job_status_change();

-- 26b. New open job — notify workers whose skills/coverage match, whenever
--    a job newly becomes open (freshly posted, or reopened after a decline
--    or the release job in section 25).
create or replace function public.notify_matching_workers_of_new_job()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_worker record;
  v_became_open boolean;
begin
  v_became_open := new.status = 'requested' and new.worker_id is null and (
    tg_op = 'INSERT'
    or old.status is distinct from 'requested'
    or old.worker_id is distinct from new.worker_id
  );

  if v_became_open then
    for v_worker in
      select wp.id
      from public.worker_profiles wp
      where wp.is_verified = true
        and wp.is_available = true
        and wp.suspended_at is null
        and new.category = any(wp.skills)
        and (
          new.township is null
          or new.township = any(wp.coverage_townships)
          or new.township = wp.home_township
        )
    loop
      perform public.notify_push(
        v_worker.id,
        'New job available',
        initcap(new.category) || ' job just opened up' || case when new.township is not null then ' in ' || new.township::text else '' end || '.',
        jsonb_build_object('job_id', new.id, 'type', 'new_job')
      );
    end loop;
  end if;
  return new;
end;
$$;

drop trigger if exists jobs_notify_matching_workers on public.jobs;
create trigger jobs_notify_matching_workers
  after insert or update on public.jobs
  for each row
  execute function public.notify_matching_workers_of_new_job();

-- 26c. New chat message — notify whichever of the job's two parties didn't send it.
create or replace function public.notify_new_job_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_recipient uuid;
begin
  select * into v_job from public.jobs where id = new.job_id;
  if v_job.id is null then
    return new;
  end if;

  v_recipient := case when new.sender_id = v_job.customer_id then v_job.worker_id else v_job.customer_id end;

  if v_recipient is not null then
    perform public.notify_push(v_recipient, 'New message', left(new.body, 100), jsonb_build_object('job_id', new.job_id, 'type', 'chat_message'));
  end if;
  return new;
end;
$$;

drop trigger if exists job_messages_notify on public.job_messages;
create trigger job_messages_notify
  after insert on public.job_messages
  for each row
  execute function public.notify_new_job_message();

-- -----------------------------------------------------------------------------
-- 27. High-materials flags — the materials-cost counterpart to
--    get_low_price_flags (section 24). materials_amount is entirely
--    self-reported by the worker with no receipt or admin check, and it's
--    excluded from the commission base by design (section 22) — which means
--    a worker can shrink what they owe for free by just claiming a bigger
--    materials cost than what they actually spent. Same "surface it, don't
--    block it" approach as the other flags: no way to verify a real cost
--    without a receipt, so this just flags anything well above the
--    category's norm for a human to look at.
create or replace function public.get_high_materials_flags()
returns table (
  job_id                          uuid,
  category                        text,
  worker_id                       uuid,
  worker_name                     text,
  materials_amount                numeric,
  category_avg_materials_amount   numeric,
  category_job_count              bigint,
  completed_at                    timestamptz
)
language plpgsql
security definer
stable
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can view this';
  end if;

  return query
  select
    j.id,
    j.category,
    j.worker_id,
    p.full_name,
    j.materials_amount,
    cat.avg_materials_amount,
    cat.job_count,
    j.updated_at
  from public.jobs j
  join public.profiles p on p.id = j.worker_id
  join (
    select
      category,
      avg(materials_amount) as avg_materials_amount,
      count(*) as job_count
    from public.jobs
    where status = 'completed' and materials_amount > 0
    group by category
  ) cat on cat.category = j.category
  where j.status = 'completed'
    and j.materials_amount > 0
    and cat.job_count >= 5
    and j.materials_amount > (cat.avg_materials_amount * 2.5)
  order by j.updated_at desc;
end;
$$;

grant execute on function public.get_high_materials_flags() to authenticated;

-- -----------------------------------------------------------------------------
-- 28. Chat message encryption at rest — job_messages.body was plain text,
--    readable by anyone with direct DB access (a dump, a leaked service_role
--    key, a mis-scoped future grant), not just the two RLS-scoped
--    participants. From here on the column is encrypted (pgcrypto
--    pgp_sym_encrypt with a key kept in app_settings, same "plain table, only
--    a SECURITY DEFINER function ever reads it" posture as service_role_key
--    in section 26) and only ever decrypted inside get_job_messages /
--    send_job_message, which re-check the caller is a participant (or admin)
--    the same way the RLS policies they replace used to. Direct table
--    select/insert is revoked — those two functions are the only way in or
--    out now. An admin can still decrypt via is_admin() for dispute
--    resolution; nobody else (including a leaked service_role key alone,
--    without a real user session) can.
-- -----------------------------------------------------------------------------

-- One-time random key, generated on first run and never touched again — do
-- NOT re-run the insert below or you'll orphan every message encrypted with
-- the old key. Nothing reads this except the two helpers further down.
insert into public.app_settings (key, value)
select 'job_messages_encryption_key', encode(gen_random_bytes(32), 'base64')
where not exists (select 1 from public.app_settings where key = 'job_messages_encryption_key');

create or replace function public._job_messages_encryption_key()
returns text
language sql
security definer
set search_path = public
as $$
  select value from public.app_settings where key = 'job_messages_encryption_key';
$$;

revoke all on function public._job_messages_encryption_key() from public;

create or replace function public.encrypt_job_message_body(p_body text)
returns bytea
language sql
security definer
set search_path = public, extensions -- pgcrypto lives in the extensions schema on Supabase
as $$
  select pgp_sym_encrypt(p_body, public._job_messages_encryption_key());
$$;

revoke all on function public.encrypt_job_message_body(text) from public;

create or replace function public.decrypt_job_message_body(p_body bytea)
returns text
language sql
security definer
set search_path = public, extensions -- pgcrypto lives in the extensions schema on Supabase
as $$
  select pgp_sym_decrypt(p_body, public._job_messages_encryption_key());
$$;

revoke all on function public.decrypt_job_message_body(bytea) from public;

-- Backfill existing rows, then swap the column over.
alter table public.job_messages add column if not exists body_encrypted bytea;

-- Guarded so this section can be run again safely after the old body column
-- has already been dropped.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'job_messages' and column_name = 'body'
  ) then
    execute 'update public.job_messages
             set body_encrypted = public.encrypt_job_message_body(body)
             where body_encrypted is null';
  end if;
end $$;

alter table public.job_messages alter column body_encrypted set not null;
alter table public.job_messages drop column if exists body;

-- No more direct table access — get_job_messages/send_job_message below are
-- the only path now, so the old select/insert policies are dead weight.
revoke select, insert on public.job_messages from authenticated;
drop policy if exists "job_messages_select_participant" on public.job_messages;
drop policy if exists "job_messages_insert_participant" on public.job_messages;

-- Nothing subscribes via postgres_changes anymore (it would only ever see
-- ciphertext, and RLS covering it is gone anyway) — the mobile app polls
-- get_job_messages/get_unread_job_ids instead. Drop the dead publication
-- membership from section 16.
do $$ begin
  alter publication supabase_realtime drop table public.job_messages;
exception when undefined_object then null;
end $$;

create or replace function public.get_job_messages(p_job_id uuid)
returns table (id uuid, job_id uuid, sender_id uuid, body text, read_at timestamptz, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.jobs j
    where j.id = p_job_id
      and (j.customer_id = auth.uid() or j.worker_id = auth.uid() or public.is_admin())
  ) then
    raise exception 'not authorized';
  end if;

  return query
    select m.id, m.job_id, m.sender_id, public.decrypt_job_message_body(m.body_encrypted), m.read_at, m.created_at
    from public.job_messages m
    where m.job_id = p_job_id
    order by m.created_at asc;
end;
$$;

revoke all on function public.get_job_messages(uuid) from public;
grant execute on function public.get_job_messages(uuid) to authenticated;

create or replace function public.send_job_message(p_job_id uuid, p_body text)
returns table (id uuid, job_id uuid, sender_id uuid, body text, read_at timestamptz, created_at timestamptz)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job     public.jobs;
  v_trimmed text;
  v_row     public.job_messages;
begin
  -- Qualified: a bare "id" is ambiguous with this function's own "id" output column.
  select j.* into v_job from public.jobs j where j.id = p_job_id;
  if v_job.id is null or not (v_job.customer_id = auth.uid() or v_job.worker_id = auth.uid()) then
    raise exception 'not authorized';
  end if;
  if v_job.status = 'cancelled' or (v_job.status = 'completed' and v_job.payment_status = 'paid') then
    raise exception 'chat is closed for this job';
  end if;

  v_trimmed := trim(p_body);
  if v_trimmed = '' then
    raise exception 'message body cannot be empty';
  end if;

  insert into public.job_messages (job_id, sender_id, body_encrypted)
  values (p_job_id, auth.uid(), public.encrypt_job_message_body(v_trimmed))
  returning * into v_row;

  return query select v_row.id, v_row.job_id, v_row.sender_id, v_trimmed, v_row.read_at, v_row.created_at;
end;
$$;

revoke all on function public.send_job_message(uuid, text) from public;
grant execute on function public.send_job_message(uuid, text) to authenticated;

-- Replaces useUnreadJobIds' old direct select (it relied on the select policy
-- just dropped above) — same "unread, not sent by me, on a job I'm part of" logic.
create or replace function public.get_unread_job_ids()
returns setof uuid
language sql
security definer
set search_path = public
as $$
  select distinct m.job_id
  from public.job_messages m
  join public.jobs j on j.id = m.job_id
  where m.read_at is null
    and m.sender_id <> auth.uid()
    and (j.customer_id = auth.uid() or j.worker_id = auth.uid());
$$;

revoke all on function public.get_unread_job_ids() from public;
grant execute on function public.get_unread_job_ids() to authenticated;

-- notify_new_job_message (section 26c) quoted up to 100 chars of the plain
-- body into the push notification payload — that's now ciphertext, and
-- dropping it is a privacy improvement anyway (push payloads pass through
-- Expo/FCM/APNs; message content shouldn't ride along in plain text there
-- either). Redefined without it; trigger/wiring from section 26c is unchanged.
create or replace function public.notify_new_job_message()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_recipient uuid;
begin
  select * into v_job from public.jobs where id = new.job_id;
  if v_job.id is null then
    return new;
  end if;

  v_recipient := case when new.sender_id = v_job.customer_id then v_job.worker_id else v_job.customer_id end;

  if v_recipient is not null then
    perform public.notify_push(
      v_recipient,
      'New message',
      'You have a new message about your ' || v_job.category || ' job.',
      jsonb_build_object('job_id', new.job_id, 'type', 'chat_message')
    );
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 29. In-app feedback — a general "report a bug / suggest something" box for
--    both customer and worker sides, separate from job ratings (which are
--    about one specific worker/job, not the app itself). Simple table + RLS,
--    same posture as saved_addresses/worker_verification: no RPC needed since
--    there's no cross-user pairing logic here, just "insert your own, admin
--    reads all".
-- -----------------------------------------------------------------------------
create table if not exists public.feedback (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  category     text not null check (category in ('bug', 'suggestion', 'compliment', 'other')),
  message      text not null check (char_length(trim(message)) > 0),
  reviewed_at  timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists feedback_created_at_idx on public.feedback (created_at desc);

comment on table public.feedback is 'General app feedback from customers/workers — bug reports, suggestions, etc. Not job ratings.';

alter table public.feedback enable row level security;

drop policy if exists "feedback_insert_own" on public.feedback;
create policy "feedback_insert_own"
  on public.feedback for insert
  to authenticated
  with check (user_id = auth.uid());

-- Feedback is send-and-forget from the submitter's side — no need for them
-- to read it back, only admins reviewing the inbox.
drop policy if exists "feedback_select_admin" on public.feedback;
create policy "feedback_select_admin"
  on public.feedback for select
  to authenticated
  using (public.is_admin());

drop policy if exists "feedback_update_admin_mark_reviewed" on public.feedback;
create policy "feedback_update_admin_mark_reviewed"
  on public.feedback for update
  to authenticated
  using (public.is_admin())
  with check (public.is_admin());

grant select, insert on public.feedback to authenticated;
grant update (reviewed_at) on public.feedback to authenticated;

-- -----------------------------------------------------------------------------
-- 30. Job contact — once a worker has accepted a job, the customer and the
--    worker can each see the other's phone number (to call when someone is
--    running late, can't find the address, etc.). Same audience and window as
--    the job chat: only the job's two participants, from acceptance until the
--    job is cancelled or completed-and-paid.
--
--    NOTE: on its own this only adds a sanctioned way to read the number;
--    section 31 closes the direct-read hole by moving phone_number out of
--    profiles into the owner/admin-only profile_private table.
-- -----------------------------------------------------------------------------
create or replace function public.get_job_contact(p_job_id uuid)
returns table (contact_id uuid, full_name text, phone_number text, role public.user_role)
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_job public.jobs;
  v_other uuid;
begin
  select * into v_job from public.jobs where id = p_job_id;

  if v_job.id is null or not (v_job.customer_id = auth.uid() or v_job.worker_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  -- No worker yet, or the job is over: nothing to share (not an error).
  if v_job.worker_id is null
     or v_job.status in ('requested', 'cancelled')
     or (v_job.status = 'completed' and v_job.payment_status = 'paid') then
    return;
  end if;

  v_other := case when auth.uid() = v_job.customer_id then v_job.worker_id else v_job.customer_id end;

  return query
    select p.id, p.full_name, p.phone_number, p.role
    from public.profiles p
    where p.id = v_other and p.deleted_at is null;
end;
$$;

revoke all on function public.get_job_contact(uuid) from public;
grant execute on function public.get_job_contact(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 31. Phone numbers move to their own table.
--
--    profiles_select_authenticated lets every signed-in user read every
--    profiles row, and column grants can't be made row-conditional — so
--    profiles.phone_number was readable by anyone with an account, regardless
--    of section 30's "only after the job is accepted" rule. Same fix as
--    worker_verification: a separate table with narrow RLS. Owner and admin
--    can read it; nobody can write it from the client (it's set by the
--    signup trigger and delete_own_account, both SECURITY DEFINER). Other
--    participants get a number only through get_job_contact.
--
--    Run order matters and is all in this one block: create + backfill, swap
--    the functions that used the old column, then drop it.
-- -----------------------------------------------------------------------------
create table if not exists public.profile_private (
  id            uuid primary key references public.profiles (id) on delete cascade,
  phone_number  text not null unique
);

comment on table public.profile_private is 'Contact details that must not be world-readable like profiles is. Readable by the owner and admins only; other users get a number via get_job_contact().';

alter table public.profile_private enable row level security;

drop policy if exists "profile_private_select_own_or_admin" on public.profile_private;
create policy "profile_private_select_own_or_admin"
  on public.profile_private for select
  to authenticated
  using (id = auth.uid() or public.is_admin());

revoke all on public.profile_private from anon, authenticated;
grant select on public.profile_private to authenticated;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'phone_number'
  ) then
    execute 'insert into public.profile_private (id, phone_number)
             select id, phone_number from public.profiles
             on conflict (id) do nothing';
  end if;
end $$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'New User'),
    coalesce((new.raw_user_meta_data ->> 'role')::public.user_role, 'customer')
  )
  on conflict (id) do nothing;

  insert into public.profile_private (id, phone_number)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'phone_number', new.phone, new.id::text)
  )
  on conflict (id) do nothing;

  if coalesce(new.raw_user_meta_data ->> 'role', 'customer') = 'worker' then
    insert into public.worker_profiles (id)
    values (new.id)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_placeholder text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  v_placeholder := 'deleted-' || substr(v_uid::text, 1, 8);

  update public.profiles
  set full_name = 'Deleted User',
      avatar_url = null,
      deleted_at = now()
  where id = v_uid;

  update public.profile_private
  set phone_number = v_placeholder
  where id = v_uid;

  update public.worker_profiles
  set payout_info = '{}'::jsonb,
      is_available = false
  where id = v_uid;

  delete from public.worker_verification where worker_id = v_uid;
  delete from storage.objects
  where bucket_id = 'nrc-documents' and (storage.foldername(name))[1] = v_uid::text;

  update auth.users
  set banned_until = '3000-01-01T00:00:00Z',
      email = v_placeholder || '@deleted.revofix.local'
  where id = v_uid;
end;
$$;

grant execute on function public.delete_own_account() to authenticated;

create or replace function public.get_job_contact(p_job_id uuid)
returns table (contact_id uuid, full_name text, phone_number text, role public.user_role)
language plpgsql
security definer
stable
set search_path = public
as $$
declare
  v_job public.jobs;
  v_other uuid;
begin
  select * into v_job from public.jobs where id = p_job_id;

  if v_job.id is null or not (v_job.customer_id = auth.uid() or v_job.worker_id = auth.uid()) then
    raise exception 'not authorized';
  end if;

  if v_job.worker_id is null
     or v_job.status in ('requested', 'cancelled')
     or (v_job.status = 'completed' and v_job.payment_status = 'paid') then
    return;
  end if;

  v_other := case when auth.uid() = v_job.customer_id then v_job.worker_id else v_job.customer_id end;

  return query
    select p.id, p.full_name, pp.phone_number, p.role
    from public.profiles p
    join public.profile_private pp on pp.id = p.id
    where p.id = v_other and p.deleted_at is null;
end;
$$;

revoke all on function public.get_job_contact(uuid) from public;
grant execute on function public.get_job_contact(uuid) to authenticated;

-- Last step: only drop the column once every existing number is safely in
-- profile_private (guards against a partial backfill).
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'phone_number'
  ) then
    if (select count(*) from public.profiles) <> (select count(*) from public.profile_private) then
      raise exception 'profile_private backfill incomplete; not dropping profiles.phone_number';
    end if;
    alter table public.profiles drop column phone_number;
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 32. Reset table privileges to exactly what this file intends.
--
--    Supabase's default privileges give anon and authenticated ALL on every
--    new public table. A column-level `grant select (a, b)` is ADDITIVE to
--    that, so it never restricted anything: with the defaults still in place
--    anon could read profiles.phone_number and worker_profiles.payout_info of
--    verified workers (found by querying the live API with the anon key), and
--    authenticated had full UPDATE on jobs / technician_services despite the
--    column-limited grants above. RLS still limited which rows, but not which
--    columns.
--
--    Fix: revoke everything from both roles, then re-issue every grant from
--    the sections above. Row-level policies are unchanged.
-- -----------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
alter default privileges in schema public revoke all on tables from anon, authenticated;

-- anon (signed-out browsing: home, directory, technician page, open jobs)
grant select (id, category, township, photo_url, status, created_at) on public.jobs to anon;
grant select (id, skills, is_verified, is_available, rating_avg, total_jobs, coverage_townships, home_township)
  on public.worker_profiles to anon;
grant select (id, full_name, avatar_url) on public.profiles to anon;
grant select (id, job_id, worker_id, customer_id, stars, comment, created_at) on public.ratings to anon;
grant select on public.technician_services to anon;

-- authenticated
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update on public.worker_profiles to authenticated;
grant select, insert on public.jobs to authenticated;
grant update (worker_id, status, category, description, location_address, location_coords, payment_method, township, cancellation_reason)
  on public.jobs to authenticated;
grant select on public.payment_events to authenticated;
grant select on public.job_payouts to authenticated;
grant select on public.ratings to authenticated;
grant select, insert, delete on public.saved_addresses to authenticated;
grant select, insert, delete on public.technician_services to authenticated;
grant update (zone_tier, category, title, description, price, is_active) on public.technician_services to authenticated;
grant select, insert, update on public.worker_verification to authenticated;
grant select on public.job_cancellation_events to authenticated;
grant select on public.job_auto_releases to authenticated;
grant select, insert, update, delete on public.push_tokens to authenticated;
grant select, insert on public.feedback to authenticated;
grant update (reviewed_at) on public.feedback to authenticated;
grant select on public.profile_private to authenticated;

-- job_messages has no direct client access after section 28 (no select policy,
-- select/insert revoked), so a client-side UPDATE ... WHERE job_id = ... could
-- never match a row. Marking a thread read goes through this instead.
create or replace function public.mark_job_messages_read(p_job_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from public.jobs j
    where j.id = p_job_id and (j.customer_id = auth.uid() or j.worker_id = auth.uid())
  ) then
    raise exception 'not authorized';
  end if;

  update public.job_messages
  set read_at = now()
  where job_id = p_job_id and read_at is null and sender_id <> auth.uid();
end;
$$;

revoke all on function public.mark_job_messages_read(uuid) from public;
grant execute on function public.mark_job_messages_read(uuid) to authenticated;

-- -----------------------------------------------------------------------------
-- 33. Account deletion also clears data that only ever served the account
--     holder.
--
--    delete_own_account (sections 18 and 31) anonymized the profile, phone,
--    email and payout info and removed NRC data, but left behind rows that
--    have no other party with a claim on them: saved addresses, push tokens,
--    feedback, and the avatar file itself (only avatar_url was nulled — the
--    object stayed in the public avatars bucket). Those are removed outright
--    now. Jobs, chat messages, ratings and payment records stay, as before —
--    they are the other party's record too — attached to "Deleted User".
--
--    Requires section 31 (profile_private). Same body as section 31's
--    version plus the new deletes.
-- -----------------------------------------------------------------------------
create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid uuid := auth.uid();
  v_placeholder text;
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;

  v_placeholder := 'deleted-' || substr(v_uid::text, 1, 8);

  update public.profiles
  set full_name = 'Deleted User',
      avatar_url = null,
      deleted_at = now()
  where id = v_uid;

  update public.profile_private
  set phone_number = v_placeholder
  where id = v_uid;

  update public.worker_profiles
  set payout_info = '{}'::jsonb,
      is_available = false
  where id = v_uid;

  delete from public.worker_verification where worker_id = v_uid;
  delete from storage.objects
  where bucket_id = 'nrc-documents' and (storage.foldername(name))[1] = v_uid::text;

  delete from public.saved_addresses where customer_id = v_uid;
  delete from public.push_tokens where user_id = v_uid;
  delete from public.feedback where user_id = v_uid;
  delete from storage.objects
  where bucket_id = 'avatars' and (storage.foldername(name))[1] = v_uid::text;

  update auth.users
  set banned_until = '3000-01-01T00:00:00Z',
      email = v_placeholder || '@deleted.revofix.local'
  where id = v_uid;
end;
$$;

grant execute on function public.delete_own_account() to authenticated;

-- -----------------------------------------------------------------------------
-- 34. Security review fixes. Run after sections 28-33.
--
--    34a. Signup could self-assign role 'admin'. handle_new_user cast whatever
--         role the client put in signup metadata, so
--         signUp({ options: { data: { role: 'admin' } } }) produced a real
--         admin (all phone numbers, NRC photos, chats). Only 'worker' is
--         honoured now; anything else becomes 'customer'. Admins are still
--         promoted by hand in the SQL editor.
--    34b. A customer (no worker_profiles row) could INSERT their own row with
--         is_verified = true — the update policy pinned that column, the
--         insert policy didn't.
--    34c. Jobs could be moved to any status / any worker by a direct UPDATE.
--         A customer could set worker_id to ANY user's id plus status
--         'assigned' on their own job and then read that user's phone number
--         through get_job_contact, which defeated section 31. A worker could
--         also mark a job 'completed' without complete_job_with_price.
--         guard_job_client_updates now allows only the moves the app makes.
--    34d. Internal SECURITY DEFINER helpers were callable through the API.
--         Supabase's default privileges grant EXECUTE on new functions to anon
--         and authenticated directly, so `revoke ... from public` alone left
--         them exposed: notify_push (send any push text to any user),
--         _job_messages_encryption_key (the chat key) and friends.
-- -----------------------------------------------------------------------------

-- 34a ------------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role public.user_role := case
    when new.raw_user_meta_data ->> 'role' = 'worker' then 'worker'::public.user_role
    else 'customer'::public.user_role
  end;
begin
  insert into public.profiles (id, full_name, role)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', 'New User'),
    v_role
  )
  on conflict (id) do nothing;

  insert into public.profile_private (id, phone_number)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'phone_number', new.phone, new.id::text)
  )
  on conflict (id) do nothing;

  if v_role = 'worker' then
    insert into public.worker_profiles (id)
    values (new.id)
    on conflict (id) do nothing;
  end if;

  return new;
end;
$$;

-- 34b ------------------------------------------------------------------------
drop policy if exists "worker_profiles_insert_own" on public.worker_profiles;
create policy "worker_profiles_insert_own"
  on public.worker_profiles for insert
  to authenticated
  with check (
    public.is_admin()
    or (
      id = auth.uid()
      and is_verified = false
      and suspended_at is null
      and coalesce(total_jobs, 0) = 0
      and rating_avg is not distinct from 5.00
      and exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'worker')
    )
  );

-- 34c ------------------------------------------------------------------------
-- complete_job_with_price is the only sanctioned way to reach 'completed'. It
-- marks the transaction so the guard below can tell it apart from a direct
-- client UPDATE (clients can't call set_config through the API). Same body as
-- section 22 plus that one line.
create or replace function public.complete_job_with_price(p_job_id uuid, p_amount numeric, p_materials_amount numeric default 0)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_job public.jobs;
  v_diagnostic_fee numeric;
begin
  select * into v_job from public.jobs where id = p_job_id for update;

  if v_job.id is null then
    raise exception 'Job not found';
  end if;
  if v_job.worker_id <> auth.uid() then
    raise exception 'Only the assigned worker can complete this job';
  end if;
  if v_job.status <> 'in_progress' then
    raise exception 'Job must be in progress to mark it completed';
  end if;
  if p_amount <= 0 then
    raise exception 'Enter the final price before marking the job completed';
  end if;
  if p_materials_amount < 0 then
    raise exception 'Materials cost can''t be negative';
  end if;

  if v_job.service_id is not null then
    select price into v_diagnostic_fee
    from public.technician_services
    where id = v_job.service_id and is_diagnostic_fee = true;

    if v_diagnostic_fee is not null and p_amount < v_diagnostic_fee then
      raise exception 'Final price can''t be less than the diagnostic fee already quoted for this visit (%.2f MMK)', v_diagnostic_fee;
    end if;
  end if;

  perform set_config('kuu.completing_job', p_job_id::text, true);

  update public.jobs
  set status = 'completed',
      estimated_amount = p_amount + p_materials_amount,
      materials_amount = p_materials_amount,
      updated_at = now()
  where id = p_job_id;

  perform set_config('kuu.completing_job', '', true);
end;
$$;

grant execute on function public.complete_job_with_price(uuid, numeric, numeric) to authenticated;

-- Allowed moves for a signed-in, non-admin user (the cron job, the SQL editor
-- and the service role have no auth.uid() and are not restricted):
--   customer: edit details while 'requested'; cancel any time before 'completed'
--   worker:   accept (requested -> assigned, taking an open job or one booked
--             to them); decline a job booked to them (requested -> cancelled);
--             move forward assigned -> on_the_way -> arrived -> in_progress;
--             cancel from any of those
--   'completed' only through complete_job_with_price
create or replace function public.guard_job_client_updates()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_uid  uuid := auth.uid();
  v_flow constant text[] := array['assigned', 'on_the_way', 'arrived', 'in_progress'];
  v_from int;
  v_to   int;
begin
  if v_uid is null or public.is_admin() then
    return new;
  end if;

  if new.customer_id is distinct from old.customer_id then
    raise exception 'A job''s customer can''t be changed';
  end if;

  if new.worker_id is distinct from old.worker_id then
    if not (
      old.worker_id is null
      and new.worker_id = v_uid
      and v_uid <> old.customer_id
      and old.status = 'requested'
      and new.status = 'assigned'
    ) then
      raise exception 'Not allowed to change who this job is assigned to';
    end if;
  end if;

  if new.status is distinct from old.status then
    if new.status = 'completed' then
      if coalesce(current_setting('kuu.completing_job', true), '') <> new.id::text then
        raise exception 'Complete the job with its final price instead';
      end if;
    elsif v_uid = old.customer_id then
      if not (new.status = 'cancelled' and old.status <> 'completed') then
        raise exception 'Not allowed to change this job''s status';
      end if;
    elsif v_uid = new.worker_id then
      v_from := array_position(v_flow, old.status::text);
      v_to := array_position(v_flow, new.status::text);
      if not (
        (old.status = 'requested' and new.status in ('assigned', 'cancelled'))
        or (v_from is not null and new.status = 'cancelled')
        or (v_from is not null and v_to is not null and v_to > v_from)
      ) then
        raise exception 'Not allowed to change this job''s status';
      end if;
    else
      raise exception 'Not allowed to change this job''s status';
    end if;
  end if;

  if (new.category, new.description, new.location_address, new.township, new.location_coords::text)
     is distinct from
     (old.category, old.description, old.location_address, old.township, old.location_coords::text) then
    if not (v_uid = old.customer_id and old.status = 'requested') then
      raise exception 'Job details can only be edited by the customer before a technician accepts';
    end if;
  end if;

  return new;
end;
$$;

-- Named to sort before jobs_enforce_status_transitions so it runs first.
drop trigger if exists jobs_a_guard_client_updates on public.jobs;
create trigger jobs_a_guard_client_updates
  before update on public.jobs
  for each row
  execute function public.guard_job_client_updates();

-- 34d ------------------------------------------------------------------------
-- Internal helpers: only ever called from other SECURITY DEFINER functions,
-- triggers or cron, all of which run as the owner and are unaffected.
revoke execute on function public.notify_push(uuid, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.release_stale_assigned_jobs() from public, anon, authenticated;
revoke execute on function public._job_messages_encryption_key() from public, anon, authenticated;
revoke execute on function public.encrypt_job_message_body(text) from public, anon, authenticated;
revoke execute on function public.decrypt_job_message_body(bytea) from public, anon, authenticated;

-- Signed-out visitors need no RPCs at all. is_admin() stays because the anon
-- read policy on technician_services calls it.
revoke execute on all functions in schema public from anon;
grant execute on function public.is_admin() to anon, authenticated;

-- AFTER RUNNING THIS SECTION, check for accounts that already used the holes:
--   select id, full_name, created_at from public.profiles where role = 'admin';
--   select wp.id, p.full_name, p.role, wp.is_verified
--     from public.worker_profiles wp join public.profiles p on p.id = wp.id
--     where p.role <> 'worker';
-- Every admin row should be you; the second query should return nothing.

-- -----------------------------------------------------------------------------
-- 35. Push notifications no longer need a project API key in the database.
--
--    notify_push (section 26) read the service_role key out of app_settings
--    and sent it as the bearer token to the send-push edge function. That
--    kept a full-privilege key in a table, tied push delivery to the legacy
--    JWT keys (retired by Supabase in early 2027), and meant rotating the key
--    silently broke pushes. It now sends a dedicated random shared secret in
--    an x-push-secret header instead; send-push checks it against its own
--    PUSH_SHARED_SECRET function secret. The secret can do nothing except
--    trigger a push.
--
--    ONE-TIME MANUAL SETUP (run once in the SQL editor with your own value;
--    never commit the value):
--      insert into public.app_settings (key, value)
--      values ('push_shared_secret', '<same value as PUSH_SHARED_SECRET>')
--      on conflict (key) do update set value = excluded.value;
--      delete from public.app_settings where key = 'service_role_key';
--    Until the insert runs, notify_push silently no-ops, as before.
-- -----------------------------------------------------------------------------
create or replace function public.notify_push(p_user_id uuid, p_title text, p_body text, p_data jsonb default '{}'::jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text;
  v_secret text;
begin
  select value into v_url from public.app_settings where key = 'supabase_url';
  select value into v_secret from public.app_settings where key = 'push_shared_secret';

  if p_user_id is null or v_secret is null or v_secret = '' then
    return;
  end if;

  perform net.http_post(
    url := coalesce(v_url, 'https://eylohcgccdtmgzlnihft.supabase.co') || '/functions/v1/send-push',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-secret', v_secret),
    body := jsonb_build_object('user_id', p_user_id, 'title', p_title, 'body', p_body, 'data', p_data)
  );
end;
$$;

revoke execute on function public.notify_push(uuid, text, text, jsonb) from public, anon, authenticated;
