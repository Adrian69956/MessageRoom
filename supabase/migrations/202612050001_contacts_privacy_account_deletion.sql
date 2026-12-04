-- Add privacy controls, contacts and admin-managed account deletion requests.
alter table public.profiles add column if not exists phone_privacy text not null default 'nobody';
alter table public.profiles drop constraint if exists profiles_allow_dm_check;
alter table public.profiles drop constraint if exists profiles_allow_dm_values;
alter table public.profiles add constraint profiles_allow_dm_values
  check (allow_dm = any (array['everyone'::text, 'nobody'::text, 'contacts'::text]));
alter table public.profiles drop constraint if exists profiles_phone_privacy_values;
alter table public.profiles add constraint profiles_phone_privacy_values
  check (phone_privacy = any (array['everyone'::text, 'nobody'::text, 'contacts'::text]));

create table if not exists public.user_contacts (
  owner_id uuid not null references auth.users(id) on delete cascade,
  contact_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (owner_id, contact_id),
  constraint user_contacts_not_self check (owner_id <> contact_id)
);
create index if not exists user_contacts_contact_idx on public.user_contacts(contact_id);
alter table public.user_contacts enable row level security;
drop policy if exists user_contacts_select_own on public.user_contacts;
create policy user_contacts_select_own on public.user_contacts
  for select to authenticated using ((select auth.uid()) = owner_id);
drop policy if exists user_contacts_insert_own on public.user_contacts;
create policy user_contacts_insert_own on public.user_contacts
  for insert to authenticated with check ((select auth.uid()) = owner_id and owner_id <> contact_id);
drop policy if exists user_contacts_delete_own on public.user_contacts;
create policy user_contacts_delete_own on public.user_contacts
  for delete to authenticated using ((select auth.uid()) = owner_id);
grant select, insert, delete on public.user_contacts to authenticated;

create table if not exists public.account_deletion_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  status text not null default 'pending'
    check (status = any (array['pending'::text, 'approved'::text, 'rejected'::text])),
  username_snapshot text,
  email_snapshot text,
  phone_snapshot text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create index if not exists account_deletion_requests_created_idx
  on public.account_deletion_requests(status, created_at desc);
create unique index if not exists account_deletion_requests_one_pending_per_user
  on public.account_deletion_requests(user_id)
  where status = 'pending' and user_id is not null;
alter table public.account_deletion_requests enable row level security;
drop policy if exists account_deletion_requests_select_own_or_admin on public.account_deletion_requests;
create policy account_deletion_requests_select_own_or_admin on public.account_deletion_requests
  for select to authenticated using ((select auth.uid()) = user_id or public.is_admin());
grant select on public.account_deletion_requests to authenticated;

create or replace function public.start_private_chat(other_user uuid)
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare existing uuid; new_chat uuid; target_allow_dm text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if other_user = auth.uid() then raise exception 'cannot chat with yourself'; end if;
  select c.id into existing
  from public.chats c
  join public.chat_members m1 on m1.chat_id = c.id and m1.user_id = auth.uid()
  join public.chat_members m2 on m2.chat_id = c.id and m2.user_id = other_user
  where c.type = 'private' limit 1;
  if existing is not null then return existing; end if;

  select p.allow_dm into target_allow_dm from public.profiles p where p.id = other_user;
  if target_allow_dm is null then raise exception 'user_not_found'; end if;
  if target_allow_dm = 'nobody' then raise exception 'dm_not_allowed'; end if;
  if target_allow_dm = 'contacts' and not exists (
    select 1 from public.user_contacts uc where uc.owner_id = other_user and uc.contact_id = auth.uid()
  ) then raise exception 'dm_not_allowed'; end if;

  insert into public.chats (type, created_by) values ('private', auth.uid()) returning id into new_chat;
  insert into public.chat_members (chat_id, user_id) values (new_chat, auth.uid()), (new_chat, other_user);
  return new_chat;
end;
$function$;

create or replace function public.start_private_chat_by_email(p_email text)
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare target_user uuid; result_chat uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_email is null or length(trim(p_email)) < 5 or position('@' in p_email) < 2 then raise exception 'invalid_email'; end if;
  select u.id into target_user from auth.users u where lower(u.email) = lower(trim(p_email)) limit 1;
  if target_user is null then return null; end if;
  if target_user = auth.uid() then raise exception 'cannot chat with yourself'; end if;
  result_chat := public.start_private_chat(target_user);
  insert into public.user_contacts(owner_id, contact_id) values (auth.uid(), target_user)
  on conflict (owner_id, contact_id) do nothing;
  return result_chat;
end;
$function$;

create or replace function public.request_account_deletion()
returns uuid language plpgsql security definer set search_path to ''
as $function$
declare request_id uuid; caller_id uuid := auth.uid();
begin
  if caller_id is null then raise exception 'not authenticated'; end if;
  select r.id into request_id from public.account_deletion_requests r
  where r.user_id = caller_id and r.status = 'pending' order by r.created_at desc limit 1;
  if request_id is not null then return request_id; end if;
  insert into public.account_deletion_requests (user_id, username_snapshot, email_snapshot, phone_snapshot)
  select caller_id, p.username, u.email::text, ph.phone
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.user_private_phones ph on ph.user_id = u.id
  where u.id = caller_id
  returning id into request_id;
  if request_id is null then raise exception 'user_not_found'; end if;
  return request_id;
end;
$function$;

create or replace function public.admin_list_account_deletion_requests()
returns table (request_id uuid,user_id uuid,username text,email text,phone text,status text,created_at timestamptz)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select r.id,r.user_id,coalesce(p.username,r.username_snapshot),coalesce(u.email::text,r.email_snapshot),
         coalesce(ph.phone,r.phone_snapshot),r.status,r.created_at
  from public.account_deletion_requests r
  left join public.profiles p on p.id=r.user_id
  left join auth.users u on u.id=r.user_id
  left join public.user_private_phones ph on ph.user_id=r.user_id
  order by (r.status='pending') desc,r.created_at desc limit 200;
end;
$function$;

create or replace function public.admin_set_account_deletion_request_status(p_request_id uuid,p_status text)
returns void language plpgsql security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_status not in ('approved','rejected') then raise exception 'invalid_status'; end if;
  update public.account_deletion_requests set status=p_status,reviewed_at=now(),reviewed_by=auth.uid()
  where id=p_request_id and status='pending';
  if not found then raise exception 'request_not_found_or_already_reviewed'; end if;
end;
$function$;

revoke all on function public.request_account_deletion() from public;
grant execute on function public.request_account_deletion() to authenticated;
revoke all on function public.admin_list_account_deletion_requests() from public;
grant execute on function public.admin_list_account_deletion_requests() to authenticated;
revoke all on function public.admin_set_account_deletion_request_status(uuid,text) from public;
grant execute on function public.admin_set_account_deletion_request_status(uuid,text) to authenticated;

create or replace function public.save_contact_by_email(p_email text)
returns uuid
language plpgsql
security definer
set search_path to ''
as $function$
declare target_user uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_email is null or length(trim(p_email)) < 5 or position('@' in p_email) < 2 then
    raise exception 'invalid_email';
  end if;
  select u.id into target_user
  from auth.users u
  where lower(u.email) = lower(trim(p_email))
  limit 1;
  if target_user is null then return null; end if;
  if target_user = auth.uid() then raise exception 'cannot_add_self'; end if;
  insert into public.user_contacts(owner_id, contact_id)
  values (auth.uid(), target_user)
  on conflict (owner_id, contact_id) do nothing;
  return target_user;
end;
$function$;
revoke all on function public.save_contact_by_email(text) from public;
grant execute on function public.save_contact_by_email(text) to authenticated;
