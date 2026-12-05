
create or replace function public.owner_list_service_notice_chats(p_include_all boolean default false)
returns table(user_id uuid,username text,display_name text,chat_id uuid,last_message text,last_message_at timestamptz,has_individual boolean)
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not coalesce(public.is_owner(),false) then raise exception 'owner_only'; end if;
  return query
    select p.id,p.username,p.display_name,c.id,lm.text,lm.created_at,
      exists(select 1 from public.staff_action_log a
        where a.action in ('service_notice_sent','personal_notice_sent')
          and a.target_type='user' and a.target_id=p.id)
    from public.profiles p
    join public.chat_members cm on cm.user_id=p.id
    join public.chats c on c.id=cm.chat_id and c.type='notice'
    left join lateral (
      select m.text,m.created_at from public.messages m
      where m.chat_id=c.id order by m.created_at desc limit 1
    ) lm on true
    where p.id<>auth.uid()
      and (coalesce(p_include_all,false) or exists(
        select 1 from public.staff_action_log a
        where a.action in ('service_notice_sent','personal_notice_sent')
          and a.target_type='user' and a.target_id=p.id))
    order by lm.created_at desc nulls last,p.username;
end; $$;
