alter table public.profiles
  add column if not exists is_official boolean not null default false,
  add column if not exists verified_until timestamptz;
alter table public.chats
  add column if not exists is_official boolean not null default false;
create table if not exists public.profile_verification_requests (
  id uuid primary key default gen_random_uuid(),
  applicant_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  admin_reply text not null default '',
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id),
  verified_until timestamptz
);
alter table public.profile_verification_requests enable row level security;
revoke all on public.profile_verification_requests from anon, authenticated;
grant select on public.profile_verification_requests to authenticated;
drop policy if exists profile_verification_requests_read_own_or_owner on public.profile_verification_requests;
create policy profile_verification_requests_read_own_or_owner
on public.profile_verification_requests for select to authenticated
using (applicant_id = (select auth.uid()) or public.is_owner());

create or replace function public.submit_profile_verification_request(p_reason text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not coalesce(public.can_use(),false) then raise exception 'account_not_allowed'; end if;
  if length(trim(coalesce(p_reason,''))) not between 10 and 1500 then raise exception 'invalid_reason'; end if;
  if exists(select 1 from public.profiles where id=auth.uid() and verified_until > now()) then raise exception 'already_verified'; end if;
  if exists(select 1 from public.profile_verification_requests where applicant_id=auth.uid() and status='pending') then raise exception 'verification_pending'; end if;
  insert into public.profile_verification_requests(applicant_id,reason) values(auth.uid(),trim(p_reason)) returning id into v_id;
  return v_id;
end; $$;

create or replace function public.owner_list_profile_verification_requests()
returns table(request_id uuid, applicant_id uuid, username text, display_name text, reason text, status text, admin_reply text, created_at timestamptz, verified_until timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  return query select r.id,r.applicant_id,p.username,p.display_name,r.reason,r.status,r.admin_reply,r.created_at,r.verified_until
    from public.profile_verification_requests r join public.profiles p on p.id=r.applicant_id
    order by (r.status='pending') desc,r.created_at desc;
end; $$;

create or replace function public.owner_review_profile_verification_request(p_request_id uuid,p_status text,p_reply text default '')
returns timestamptz language plpgsql security definer set search_path = '' as $$
declare v_req public.profile_verification_requests%rowtype; v_until timestamptz; v_message text;
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  if p_status not in ('approved','rejected') then raise exception 'invalid_status'; end if;
  select * into v_req from public.profile_verification_requests where id=p_request_id for update;
  if not found then raise exception 'request_not_found'; end if;
  if v_req.status <> 'pending' then raise exception 'request_already_reviewed'; end if;
  if p_status='approved' then
    v_until:=now()+interval '90 days';
    update public.profiles set verified_until=v_until where id=v_req.applicant_id;
    v_message:='Поздравляем! Ваша заявка на галочку одобрена. Галочка действует до '||to_char(v_until at time zone 'UTC','DD.MM.YYYY HH24:MI')||' UTC. Нажмите «Узнать срок действия» в настройках аккаунта, чтобы проверить оставшееся время.';
  else
    v_message:='Ваша заявка на получение галочки отклонена.'||case when nullif(trim(coalesce(p_reply,'')),'') is not null then E'\nКомментарий: '||left(trim(p_reply),1500) else '' end;
  end if;
  update public.profile_verification_requests set status=p_status,admin_reply=left(coalesce(p_reply,''),1500),reviewed_at=now(),reviewed_by=auth.uid(),verified_until=v_until where id=p_request_id;
  perform public.owner_send_service_notice(v_req.applicant_id,v_message);
  return v_until;
end; $$;

create or replace function public.owner_reply_service_notice(p_user_id uuid,p_message text)
returns integer language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  if p_user_id is null or p_user_id=auth.uid() then raise exception 'invalid_target'; end if;
  return public.owner_send_service_notice(p_user_id,p_message);
end; $$;

create or replace function public.owner_list_service_notice_chats(p_include_all boolean default false)
returns table(user_id uuid,username text,display_name text,chat_id uuid,last_message text,last_message_at timestamptz,has_individual boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  return query
    select p.id,p.username,p.display_name,c.id,lm.text,lm.created_at,
      exists(select 1 from public.staff_action_log a where a.action='service_notice_sent' and a.target_type='user' and a.target_id=p.id)
    from public.profiles p join public.chat_members cm on cm.user_id=p.id
    join public.chats c on c.id=cm.chat_id and c.type='notice'
    left join lateral (select m.text,m.created_at from public.messages m where m.chat_id=c.id order by m.created_at desc limit 1) lm on true
    where p.id<>auth.uid() and (coalesce(p_include_all,false) or exists(
      select 1 from public.staff_action_log a where a.action='service_notice_sent' and a.target_type='user' and a.target_id=p.id))
    order by lm.created_at desc nulls last,p.username;
end; $$;

create or replace function public.owner_get_service_notice_thread(p_user_id uuid)
returns table(message_id uuid,message_text text,created_at timestamptz,sender_id uuid)
language plpgsql security definer set search_path = '' as $$
declare v_chat uuid;
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  select c.id into v_chat from public.chat_members cm join public.chats c on c.id=cm.chat_id
    where cm.user_id=p_user_id and c.type='notice' limit 1;
  if v_chat is null then return; end if;
  return query select m.id,m.text,m.created_at,m.sender_id from public.messages m
    where m.chat_id=v_chat order by m.created_at desc limit 100;
end; $$;

revoke all on function public.submit_profile_verification_request(text) from public,anon;
revoke all on function public.owner_list_profile_verification_requests() from public,anon;
revoke all on function public.owner_review_profile_verification_request(uuid,text,text) from public,anon;
revoke all on function public.owner_reply_service_notice(uuid,text) from public,anon;
revoke all on function public.owner_list_service_notice_chats(boolean) from public,anon;
revoke all on function public.owner_get_service_notice_thread(uuid) from public,anon;
grant execute on function public.submit_profile_verification_request(text) to authenticated;
grant execute on function public.owner_list_profile_verification_requests() to authenticated;
grant execute on function public.owner_review_profile_verification_request(uuid,text,text) to authenticated;
grant execute on function public.owner_reply_service_notice(uuid,text) to authenticated;
grant execute on function public.owner_list_service_notice_chats(boolean) to authenticated;
grant execute on function public.owner_get_service_notice_thread(uuid) to authenticated;

update public.profiles set is_official=true,avatar_url=coalesce(avatar_url,'https://msgroom.pages.dev/icon.svg')
where id='ba091641-4d1f-4ee2-94a8-b8d664cf36ab' and username='MessageRoom_Off';
update public.chats set is_official=true
where id='abe23b33-1de7-408f-919b-0c25ddf1aa04' and type='system' and title='MessageRoom';
