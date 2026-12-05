create or replace function public.check_my_profile_verification()
returns text language plpgsql security definer set search_path = '' as $$
declare v_until timestamptz; v_chat uuid; v_text text;
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  select verified_until into v_until from public.profiles where id=auth.uid();
  if v_until is null or v_until<=now() then
    v_text:='Сейчас у вас нет действующей галочки.';
  else
    v_text:='Ваша галочка действует ещё '||greatest(0,extract(day from (v_until-now()))::int)||' дн. и '||
      greatest(0,extract(hour from (v_until-now()))::int)||' ч. До '||to_char(v_until at time zone 'UTC','DD.MM.YYYY HH24:MI')||' UTC.';
  end if;
  v_chat:=public._get_or_create_user_notice_chat(auth.uid());
  insert into public.messages(chat_id,sender_id,text) values(v_chat,null,v_text);
  return v_text;
end; $$;
revoke all on function public.check_my_profile_verification() from public,anon;
grant execute on function public.check_my_profile_verification() to authenticated;
