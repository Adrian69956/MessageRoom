create table if not exists public.donationalerts_donations (
  donation_id text primary key,
  donor_name text not null default '',
  message text not null default '',
  amount numeric(12,2) not null default 0,
  currency text not null default '',
  donated_at timestamptz,
  reviewed_at timestamptz,
  reviewed_by uuid,
  created_at timestamptz not null default now()
);
alter table public.donationalerts_donations enable row level security;
revoke all on public.donationalerts_donations from anon, authenticated;
grant all on public.donationalerts_donations to service_role;
