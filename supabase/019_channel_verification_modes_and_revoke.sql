-- Allow ordinary channel verification applications without organization claims.
create or replace function public.submit_channel_verification_request(
  p_chat_id uuid,
  p_organization_name text,
  p_website_url text,
  p_social_links text default '',
  p_details text default ''
) returns uuid
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_role text;
  v_chat public.chats%rowtype;
  v_org text := trim(coalesce(p_organization_name,''));
  v_url text := trim(coalesce(p_website_url,''));
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  if not coalesce(public.can_use(),false) then raise exception 'account_not_allowed'; end if;
  select * into v_chat from public.chats where id=p_chat_id and type='channel' for update;
  if not found then raise exception 'channel_not_found'; end if;
  select role into v_role from public.chat_members where chat_id=p_chat_id and user_id=auth.uid();
  if coalesce(v_role,'') <> 'owner' then raise exception 'channel_owner_only'; end if;
  if v_chat.visibility <> 'public' or nullif(trim(v_chat.username),'') is null then
    raise exception 'channel_must_be_public';
  end if;
  if v_chat.is_verified then raise exception 'already_verified'; end if;
  if v_org <> '' then
    if length(v_org) not between 2 and 120 then raise exception 'invalid_organization_name'; end if;
    if v_url !~* '^https?://[^[:space:]]+\.[^[:space:]]+' then raise exception 'invalid_website_url'; end if;
  elsif v_url <> '' then
    raise exception 'invalid_organization_name';
  end if;
  if length(coalesce(p_social_links,''))>1000 or length(coalesce(p_details,''))>1500 then
    raise exception 'verification_text_too_long';
  end if;
  if exists(select 1 from public.channel_verification_requests where chat_id=p_chat_id and status='pending') then
    raise exception 'verification_pending';
  end if;
  insert into public.channel_verification_requests(chat_id,applicant_id,organization_name,website_url,social_links,details)
  values(p_chat_id,auth.uid(),nullif(v_org,''),nullif(v_url,''),left(coalesce(p_social_links,''),1000),left(coalesce(p_details,''),1500))
  returning id into v_id;
  return v_id;
end;
$function$;

-- Immediate revocation is restricted to the MessageRoom owner.
create or replace function public.owner_revoke_profile_verification(
  p_user_id uuid,
  p_reason text default ''
) returns boolean
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not coalesce(public.is_owner(), false) then raise exception 'forbidden'; end if;
  if p_user_id is null then raise exception 'invalid_user'; end if;
  update public.profiles
     set verified_until = null
   where id = p_user_id and verified_until is not null;
  if not found then return false; end if;
  return true;
end;
$function$;
revoke all on function public.owner_revoke_profile_verification(uuid,text) from public, anon;
grant execute on function public.owner_revoke_profile_verification(uuid,text) to authenticated;
