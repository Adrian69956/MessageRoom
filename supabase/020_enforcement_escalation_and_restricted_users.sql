-- Enforcement and moderation improvements: 1000-hour limits, same-reason warning escalation,
-- chat-wide messaging restrictions, service notices, restricted-user views and ban appeals.

alter table public.user_restrictions drop constraint if exists user_restrictions_restriction_type_check;
alter table public.user_restrictions add constraint user_restrictions_restriction_type_check
  check (restriction_type = any (array['posts','comments','media','chats']::text[]));

create or replace function public.get_my_profile_verification_status()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_until timestamptz; v_request jsonb;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 select verified_until into v_until from public.profiles where id=auth.uid();
 select jsonb_build_object('id',r.id,'status',r.status,'admin_reply',r.admin_reply,'created_at',r.created_at,'verified_until',r.verified_until)
 into v_request from public.profile_verification_requests r where r.applicant_id=auth.uid() order by r.created_at desc limit 1;
 return jsonb_build_object('verified_until',v_until,'request',v_request);
end $$;
revoke all on function public.get_my_profile_verification_status() from public,anon;
grant execute on function public.get_my_profile_verification_status() to authenticated;

create or replace function public.admin_set_restriction(target uuid,kind text,duration_hours integer,restriction_reason text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare new_id uuid; notice_chat uuid; v_start timestamptz:=now(); v_end timestamptz;
begin
 if not(public.is_owner() or public.is_admin_role()) then raise exception 'forbidden'; end if;
 if kind not in('posts','comments','media','chats') then raise exception 'invalid_restriction'; end if;
 if duration_hours<1 or duration_hours>1000 then raise exception 'duration_must_be_1_to_1000_hours'; end if;
 if target=auth.uid() or exists(select 1 from public.app_admins where user_id=target) or exists(select 1 from public.app_roles where user_id=target) then raise exception 'cannot_restrict_staff'; end if;
 if nullif(trim(restriction_reason),'') is null then raise exception 'reason_required'; end if;
 if not exists(select 1 from public.profiles where id=target) then raise exception 'user_not_found'; end if;
 v_end:=v_start+make_interval(hours=>duration_hours);
 insert into public.user_restrictions(user_id,restriction_type,reason,created_by,created_at,expires_at)
 values(target,kind,trim(restriction_reason),auth.uid(),v_start,v_end) returning id into new_id;
 insert into public.staff_action_log(actor_id,action,target_type,target_id,details)
 values(auth.uid(),'restriction_issued','user',target,jsonb_build_object('restriction_id',new_id,'type',kind,'hours',duration_hours,'reason',trim(restriction_reason),'starts_at',v_start,'expires_at',v_end));
 notice_chat:=public._get_or_create_user_notice_chat(target);
 insert into public.messages(chat_id,sender_id,text) values(notice_chat,null,
 'Вам выдано временное ограничение. '||'Причина: '||trim(restriction_reason)||E'\n'||
 'Тип: '||case kind when 'posts' then 'запрет публикаций' when 'comments' then 'запрет комментариев' when 'media' then 'запрет загрузки медиа' else 'запрет отправки сообщений во всех чатах' end||E'\n'||
 'Срок: '||duration_hours||' ч.'||E'\n'||
 'Начало: '||to_char(v_start,'DD.MM.YYYY HH24:MI:SS TZ')||E'\n'||
 'Окончание: '||to_char(v_end,'DD.MM.YYYY HH24:MI:SS TZ'));
 return new_id;
end $$;

create or replace function public.staff_issue_warning(target uuid,warning_reason text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare new_id uuid; notice_chat uuid; v_count integer; v_level integer; v_text text;
begin
 if not(public.is_owner() or public.is_moderator()) then raise exception 'forbidden'; end if;
 if target=auth.uid() or exists(select 1 from public.app_admins where user_id=target) or exists(select 1 from public.app_roles where user_id=target) then raise exception 'cannot_warn_staff'; end if;
 if nullif(trim(warning_reason),'') is null then raise exception 'reason_required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(target::text||':'||lower(trim(warning_reason)),0));
 select count(*) into v_count from public.user_warnings where user_id=target and lower(trim(reason))=lower(trim(warning_reason));
 if v_count>=3 then raise exception 'warning_limit_reached'; end if;
 v_level:=v_count+1;
 insert into public.user_warnings(user_id,issued_by,reason) values(target,auth.uid(),trim(warning_reason)) returning id into new_id;
 insert into public.staff_action_log(actor_id,action,target_type,target_id,details)
 values(auth.uid(),'warning_issued','user',target,jsonb_build_object('warning_id',new_id,'reason',trim(warning_reason),'warning_number',v_level));
 notice_chat:=public._get_or_create_user_notice_chat(target);
 if v_level=1 then v_text:='ПРЕДУПРЕЖДЕНИЕ 1/3'||E'\n'||'Причина: '||trim(warning_reason)||E'\n'||'Пожалуйста, ознакомьтесь с правилами и не повторяйте нарушение.';
 elsif v_level=2 then v_text:='СЕРЬЁЗНОЕ ПРЕДУПРЕЖДЕНИЕ 2/3'||E'\n'||'Причина: '||trim(warning_reason)||E'\n'||'Нарушение повторяется. Следующее предупреждение за эту же причину приведёт к блокировке доступа к мессенджеру. Вы можете оспорить решение через Центр поддержки.';
 else
  update public.profiles set banned=true where id=target;
  v_text:='АККАУНТ ЗАБЛОКИРОВАН · ПРЕДУПРЕЖДЕНИЕ 3/3'||E'\n'||'Причина: '||trim(warning_reason)||E'\n'||'Доступ к мессенджеру заблокирован из-за трёх предупреждений за одно и то же нарушение.'||E'\n'||'Если вы считаете решение ошибочным, подайте апелляцию через раздел «Настройки» → «Апелляция блокировки».';
 end if;
 insert into public.messages(chat_id,sender_id,text) values(notice_chat,null,v_text);
 return new_id;
end $$;

create or replace function public.owner_list_restricted_users()
returns jsonb language plpgsql security definer set search_path=''
as $$
begin
 if not(public.is_owner() or public.is_admin_role()) then raise exception 'forbidden'; end if;
 return coalesce((select jsonb_agg(jsonb_build_object(
 'user_id',p.id,'username',p.username,'display_name',p.display_name,'banned',p.banned,'last_sign_in_at',u.last_sign_in_at,
 'active_restrictions',(select count(*) from public.user_restrictions r where r.user_id=p.id and r.revoked_at is null and r.expires_at>now()),
 'last_reason',(select r.reason from public.user_restrictions r where r.user_id=p.id order by r.created_at desc limit 1),
 'last_restriction_until',(select max(r.expires_at) from public.user_restrictions r where r.user_id=p.id and r.revoked_at is null and r.expires_at>now()),
 'warnings',(select count(*) from public.user_warnings w where w.user_id=p.id)
 ) order by p.username) from public.profiles p join auth.users u on u.id=p.id
 where p.banned or exists(select 1 from public.user_restrictions r where r.user_id=p.id and r.revoked_at is null and r.expires_at>now())),'[]'::jsonb);
end $$;
revoke all on function public.owner_list_restricted_users() from public,anon;
grant execute on function public.owner_list_restricted_users() to authenticated;

create or replace function public.owner_get_restricted_user_detail(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_profile jsonb; v_restrictions jsonb; v_warnings jsonb; v_posts integer; v_chats integer;
begin
 if not(public.is_owner() or public.is_admin_role()) then raise exception 'forbidden'; end if;
 select jsonb_build_object('id',p.id,'username',p.username,'display_name',p.display_name,'banned',p.banned,'created_at',p.created_at,'last_sign_in_at',u.last_sign_in_at)
 into v_profile from public.profiles p join auth.users u on u.id=p.id where p.id=p_user_id;
 if v_profile is null then raise exception 'user_not_found'; end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'type',r.restriction_type,'reason',r.reason,'created_by',r.created_by,'created_at',r.created_at,'expires_at',r.expires_at,'revoked_at',r.revoked_at,'active',(r.revoked_at is null and r.expires_at>now())) order by r.created_at desc),'[]'::jsonb)
 into v_restrictions from public.user_restrictions r where r.user_id=p_user_id;
 select coalesce(jsonb_agg(jsonb_build_object('id',w.id,'reason',w.reason,'created_at',w.created_at) order by w.created_at desc),'[]'::jsonb)
 into v_warnings from public.user_warnings w where w.user_id=p_user_id;
 select count(*) into v_posts from public.post_reports where post_author_id=p_user_id;
 select count(*) into v_chats from public.chat_reports cr join public.chats c on c.id=cr.chat_id
 where exists(select 1 from public.chat_members m where m.chat_id=c.id and m.user_id=p_user_id);
 return jsonb_build_object('profile',v_profile,'restrictions',v_restrictions,'warnings',v_warnings,'post_reports',v_posts,'chat_reports',v_chats);
end $$;
revoke all on function public.owner_get_restricted_user_detail(uuid) from public,anon;
grant execute on function public.owner_get_restricted_user_detail(uuid) to authenticated;

create or replace function public.submit_messenger_ban_appeal(p_text text)
returns uuid language plpgsql security definer set search_path=''
as $$
declare v_ticket uuid; v_username text;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 if length(trim(coalesce(p_text,''))) not between 20 and 3000 then raise exception 'appeal_text_invalid'; end if;
 if not exists(select 1 from public.profiles where id=auth.uid() and banned) then raise exception 'account_not_blocked'; end if;
 select username into v_username from public.profiles where id=auth.uid();
 insert into public.support_tickets(user_id,category,subject,description)
 values(auth.uid(),'appeal','Апелляция блокировки · @'||coalesce(v_username,'user'),trim(p_text)) returning id into v_ticket;
 insert into public.support_messages(ticket_id,sender_id,body) values(v_ticket,auth.uid(),'Апелляция блокировки: '||trim(p_text));
 return v_ticket;
end $$;
revoke all on function public.submit_messenger_ban_appeal(text) from public,anon;
grant execute on function public.submit_messenger_ban_appeal(text) to authenticated;

create or replace function public.get_my_enforcement_status()
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_banned boolean; v_active jsonb;
begin
 if auth.uid() is null then raise exception 'not_authenticated'; end if;
 select banned into v_banned from public.profiles where id=auth.uid();
 select coalesce(jsonb_agg(jsonb_build_object('type',restriction_type,'reason',reason,'created_at',created_at,'expires_at',expires_at) order by created_at desc),'[]'::jsonb)
 into v_active from public.user_restrictions where user_id=auth.uid() and revoked_at is null and expires_at>now();
 return jsonb_build_object('banned',coalesce(v_banned,false),'restrictions',v_active);
end $$;
revoke all on function public.get_my_enforcement_status() from public,anon;
grant execute on function public.get_my_enforcement_status() to authenticated;

drop policy if exists chats_select on public.chats;
create policy chats_select on public.chats for select to authenticated
using ((public.can_use() and public.is_chat_member(id)) or (type='notice' and public.is_chat_member(id)));
drop policy if exists members_select on public.chat_members;
create policy members_select on public.chat_members for select to authenticated
using (((public.can_use() or public.chat_type(chat_id)='notice') and public.is_chat_member(chat_id) and ((user_id=auth.uid()) or public.chat_type(chat_id)<>'system')));
drop policy if exists messages_select on public.messages;
create policy messages_select on public.messages for select to authenticated
using ((public.can_use() and public.is_chat_member(chat_id)) or (public.chat_type(chat_id)='notice' and public.is_chat_member(chat_id)));
drop policy if exists messages_insert on public.messages;
create policy messages_insert on public.messages for insert to authenticated
with check (sender_id=auth.uid() and public.can_use() and public.is_chat_member(chat_id)
 and public.chat_type(chat_id)<>'notice' and (public.chat_type(chat_id)<>'system' or public.is_admin())
 and not public.private_chat_blocked(chat_id) and not public.has_active_restriction(auth.uid(),'chats')
 and (public.chat_type(chat_id)<>'channel' or exists(select 1 from public.chat_members m where m.chat_id=messages.chat_id and m.user_id=auth.uid() and m.role in('owner','admin')))
 and (public.chat_type(chat_id) not in('group','channel') or exists(select 1 from public.chat_members m where m.chat_id=messages.chat_id and m.user_id=auth.uid() and m.can_send_messages)));

-- Do not expose moderation RPCs to anonymous clients.
revoke all on function public.admin_set_restriction(uuid,text,integer,text) from public,anon;
grant execute on function public.admin_set_restriction(uuid,text,integer,text) to authenticated;
revoke all on function public.staff_issue_warning(uuid,text) from public,anon;
grant execute on function public.staff_issue_warning(uuid,text) to authenticated;
revoke all on function public.staff_send_user_notice(uuid,text) from public,anon;
grant execute on function public.staff_send_user_notice(uuid,text) to authenticated;
