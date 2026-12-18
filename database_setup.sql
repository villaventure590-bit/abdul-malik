-- Run this complete script in the NEW Supabase project's SQL Editor.
-- It creates the starter database and four apartment records.
create extension if not exists pgcrypto;

create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create table if not exists public.flats (
  id uuid primary key default gen_random_uuid(),
  flat_number integer not null unique,
  status text not null default 'vacant' check (status in ('vacant','occupied')),
  monthly_rent numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  father_name text,
  cnic text not null,
  phone text not null,
  address text,
  created_at timestamptz not null default now()
);
create table if not exists public.rental_agreements (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id),
  flat_id uuid not null references public.flats(id),
  monthly_rent numeric(12,2) not null check(monthly_rent >= 0),
  security_deposit numeric(12,2) not null default 0,
  start_date date not null,
  end_date date,
  due_day integer not null default 10 check(due_day between 1 and 28),
  status text not null default 'active' check(status in ('active','ended')),
  created_at timestamptz not null default now()
);
create table if not exists public.rent_invoices (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.rental_agreements(id),
  billing_month date not null,
  due_date date not null,
  amount_due numeric(12,2) not null check(amount_due >= 0),
  status text not null default 'unpaid' check(status in ('unpaid','partially_paid','paid')),
  created_at timestamptz not null default now(),
  unique(agreement_id,billing_month)
);
create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.rent_invoices(id),
  amount numeric(12,2) not null check(amount > 0),
  payment_date date not null default current_date,
  payment_method text not null check(payment_method in ('cash','bank_transfer','jazzcash','easypaisa')),
  transaction_reference text,
  notes text,
  recorded_by uuid references auth.users(id),
  created_at timestamptz not null default now()
);
create table if not exists public.reminder_logs (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.rent_invoices(id),
  reminder_type text not null,
  sent_at timestamptz not null default now(),
  status text not null default 'logged'
);

insert into public.flats(flat_number,status) values
(1,'vacant'),(2,'vacant'),(3,'vacant'),(4,'vacant')
on conflict(flat_number) do nothing;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists(select 1 from public.admin_users where user_id = auth.uid());
$$;
revoke all on function public.is_admin() from public;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_users enable row level security;
alter table public.flats enable row level security;
alter table public.tenants enable row level security;
alter table public.rental_agreements enable row level security;
alter table public.rent_invoices enable row level security;
alter table public.payments enable row level security;
alter table public.reminder_logs enable row level security;

drop policy if exists "admin can read own admin row" on public.admin_users;
create policy "admin can read own admin row" on public.admin_users
for select to authenticated using (user_id = auth.uid());

drop policy if exists "admins manage flats" on public.flats;
create policy "admins manage flats" on public.flats
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage tenants" on public.tenants;
create policy "admins manage tenants" on public.tenants
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage agreements" on public.rental_agreements;
create policy "admins manage agreements" on public.rental_agreements
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage invoices" on public.rent_invoices;
create policy "admins manage invoices" on public.rent_invoices
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage payments" on public.payments;
create policy "admins manage payments" on public.payments
for all to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "admins manage reminder logs" on public.reminder_logs;
create policy "admins manage reminder logs" on public.reminder_logs
for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- IMPORTANT: after creating the owner in Authentication > Users,
-- replace the email below and run this separately:
-- insert into public.admin_users(user_id)
-- select id from auth.users where email = 'YOUR_OWNER_EMAIL@example.com'
-- on conflict(user_id) do nothing;
