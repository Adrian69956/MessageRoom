-- Admin-only user detail and full conversation inspection.
create or replace function public.admin_user_detail(p_user_id uuid)
returns table (
  user_id uuid, display_name text, username text, email text, phone text,
  created_at timestamptz, last_sign_in_at timestamptz, banned boolean, bio text, status text
)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select p.id,p.display_name,p.username,u.email::text,ph.phone,u.created_at,u.last_sign_in_at,
         p.banned,p.bio,p.status
  from public.profiles p
  join auth.users u on u.id=p.id
  left join public.user_private_phones ph on ph.user_id=p.id
  where p.id=p_user_id;
end;
$function$;

create or replace function public.admin_user_chats(p_user_id uuid)
returns table (
  chat_id uuid, chat_type text, title text, created_at timestamptz,
  last_message_at timestamptz, participants jsonb
)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  return query
  select c.id,c.type,c.title,c.created_at,
         (select max(m.created_at) from public.messages m where m.chat_id=c.id),
         coalesce((
           select jsonb_agg(jsonb_build_object('id',p.id,'display_name',p.display_name,'username',p.username) order by p.display_name)
           from public.chat_members cm join public.profiles p on p.id=cm.user_id
           where cm.chat_id=c.id and cm.user_id<>p_user_id
         ),'[]'::jsonb)
  from public.chat_members own join public.chats c on c.id=own.chat_id
  where own.user_id=p_user_id
  order by (select max(m.created_at) from public.messages m where m.chat_id=c.id) desc nulls last,c.created_at desc
  limit 300;
end;
$function$;

create or replace function public.admin_chat_messages(p_chat_id uuid,p_limit integer default 500)
returns table (
  message_id uuid, sender_id uuid, sender_name text, sender_username text,
  message_text text, created_at timestamptz, edited_at timestamptz,
  media_type text, media_path text, voice_path text, voice_ms integer, reply_to uuid
)
language plpgsql stable security definer set search_path to ''
as $function$
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if not exists(select 1 from public.chats c where c.id=p_chat_id) then raise exception 'chat_not_found'; end if;
  return query
  select m.id,m.sender_id,coalesce(p.display_name,'Пользователь'),p.username,
         m.text,m.created_at,m.edited_at,m.media_type,m.media_path,m.voice_path,m.voice_ms,m.reply_to
  from (
    select msg.* from public.messages msg where msg.chat_id=p_chat_id
    order by msg.created_at desc,msg.id desc limit greatest(1,least(coalesce(p_limit,500),1000))
  ) m left join public.profiles p on p.id=m.sender_id
  order by m.created_at asc,m.id asc;
end;
$function$;

revoke all on function public.admin_user_detail(uuid) from public;
revoke all on function public.admin_user_chats(uuid) from public;
revoke all on function public.admin_chat_messages(uuid,integer) from public;
grant execute on function public.admin_user_detail(uuid) to authenticated;
grant execute on function public.admin_user_chats(uuid) to authenticated;
grant execute on function public.admin_chat_messages(uuid,integer) to authenticated;
