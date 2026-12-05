-- Moderation audit history, appeal history and automatic expiry notifications.
alter table public.user_restrictions
  add column if not exists expiry_notified_at timestamptz;

update public.user_restrictions
set expiry_notified_at = now()
where revoked_at is null and expires_at <= now() and expiry_notified_at is null;

create or replace function public.process_expired_user_restrictions()
returns integer language plpgsql security definer set search_path = '' as $$
declare r public.user_restrictions%rowtype; notice_chat uuid; v_count integer := 0;
begin
  for r in select * from public.user_restrictions
    where revoked_at is null and expires_at <= now() and expiry_notified_at is null
    order by expires_at for update skip locked
  loop
    update public.user_restrictions set expiry_notified_at=now() where id=r.id;
    notice_chat := public._get_or_create_user_notice_chat(r.user_id);
    insert into public.messages(chat_id,sender_id,text) values(notice_chat,null,
      'Срок вашего ограничения истёк. Ограничение больше не действует.'||E'\\n'||
      'Причина: '||r.reason||E'\\n'||
      'Тип: '||case r.restriction_type when 'posts' then 'запрет публикаций' when 'comments' then 'запрет комментариев' when 'media' then 'запрет загрузки медиа' else 'запрет отправки сообщений во всех чатах' end||E'\\n'||
      'Окончание: '||to_char(r.expires_at,'DD.MM.YYYY HH24:MI:SS TZ'));
    insert into public.staff_action_log(actor_id,action,target_type,target_id,details)
      values(null,'restriction_expired','user',r.user_id,jsonb_build_object('restriction_id',r.id,'type',r.restriction_type,'reason',r.reason,'expires_at',r.expires_at));
    v_count:=v_count+1;
  end loop;
  return v_count;
end; $$;
revoke all on function public.process_expired_user_restrictions() from public,anon,authenticated;

create or replace function public.owner_get_user_moderation_history(p_user_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_actions jsonb; v_appeals jsonb;
begin
  if auth.uid() is null or not (public.is_owner() or public.is_admin_role()) then raise exception 'forbidden'; end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',l.id,'action',l.action,'actor_id',l.actor_id,
    'actor_name',coalesce(p.display_name,p.username,'Система'),'actor_username',p.username,
    'created_at',l.created_at,'details',l.details) order by l.created_at desc),'[]'::jsonb)
  into v_actions from public.staff_action_log l left join public.profiles p on p.id=l.actor_id
  where l.target_type='user' and l.target_id=p_user_id
    and l.action in('warning_issued','restriction_issued','restriction_revoked','restriction_expired','user_banned','user_unbanned');
  select coalesce(jsonb_agg(jsonb_build_object('id',t.id,'subject',t.subject,'description',t.description,
    'status',t.status,'created_at',t.created_at,'updated_at',t.updated_at,'closed_at',t.closed_at)
    order by t.created_at desc),'[]'::jsonb)
  into v_appeals from public.support_tickets t where t.user_id=p_user_id and t.category='appeal';
  return jsonb_build_object('actions',v_actions,'appeals',v_appeals);
end; $$;
revoke all on function public.owner_get_user_moderation_history(uuid) from public,anon;
grant execute on function public.owner_get_user_moderation_history(uuid) to authenticated;

create or replace function public.admin_set_banned(target uuid,value boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if target=auth.uid() then raise exception 'cannot ban yourself'; end if;
  update public.profiles set banned=value where id=target;
  insert into public.staff_action_log(actor_id,action,target_type,target_id,details)
    values(auth.uid(),case when value then 'user_banned' else 'user_unbanned' end,'user',target,jsonb_build_object('banned',value));
end; $$;
revoke all on function public.admin_set_banned(uuid,boolean) from public,anon;
grant execute on function public.admin_set_banned(uuid,boolean) to authenticated;

create extension if not exists pg_cron with schema pg_catalog;
select cron.unschedule(jobid) from cron.job where jobname='messageroom-expire-restrictions';
select cron.schedule('messageroom-expire-restrictions','* * * * *','select public.process_expired_user_restrictions();');
