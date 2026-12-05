
create or replace function public.protect_profile_verification_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (new.is_official is distinct from old.is_official
      or new.verified_until is distinct from old.verified_until)
     and not coalesce(public.is_owner(),false) then
    raise exception 'protected_profile_verification_fields';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_profile_verification_fields on public.profiles;
create trigger protect_profile_verification_fields
before update on public.profiles
for each row execute function public.protect_profile_verification_fields();

create or replace function public.protect_chat_official_field()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_official is distinct from old.is_official
     and not coalesce(public.is_owner(),false) then
    raise exception 'protected_chat_official_field';
  end if;
  return new;
end;
$$;

drop trigger if exists protect_chat_official_field on public.chats;
create trigger protect_chat_official_field
before update on public.chats
for each row execute function public.protect_chat_official_field();

revoke all on function public.protect_profile_verification_fields() from public,anon,authenticated;
revoke all on function public.protect_chat_official_field() from public,anon,authenticated;
