create table if not exists public.donationalerts_oauth_state (
  state_hash text primary key,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null
);
alter table public.donationalerts_oauth_state enable row level security;
revoke all on public.donationalerts_oauth_state from anon, authenticated;
grant all on public.donationalerts_oauth_state to service_role;

create table if not exists public.donationalerts_oauth_tokens (
  id boolean primary key default true check (id = true),
  access_token text not null,
  refresh_token text,
  token_type text not null default 'Bearer',
  scope text,
  expires_at timestamptz,
  da_user_id text,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.donationalerts_oauth_tokens enable row level security;
revoke all on public.donationalerts_oauth_tokens from anon, authenticated;
grant all on public.donationalerts_oauth_tokens to service_role;
