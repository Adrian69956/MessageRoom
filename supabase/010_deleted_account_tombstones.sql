-- Preserve a profile tombstone when an Auth user is deleted.
-- The profile id is intentionally no longer cascading from auth.users:
-- old chat/post references must keep resolving to "Пользователь удалён".

alter table public.profiles
  add column if not exists deleted_at timestamptz;

alter table public.profiles
  drop constraint if exists profiles_id_fkey;

create or replace function public.tombstone_deleted_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  tombstone_username text := 'deleted_' || left(replace(old.id::text, '-', ''), 16);
begin
  perform pg_catalog.set_config('app.allow_profile_tombstone', 'on', true);

  insert into public.profiles (
    id, display_name, username, bio, allow_dm, avatar_url,
    last_seen_privacy, status, city, birthday, links,
    show_extra, phone_privacy, deleted_at
  )
  values (
    old.id, 'Пользователь удалён', tombstone_username, null, 'nobody', null,
    'nobody', null, null, null, '{}'::jsonb,
    false, 'nobody', now()
  )
  on conflict (id) do update
  set display_name = 'Пользователь удалён',
      username = tombstone_username,
      bio = null,
      allow_dm = 'nobody',
      avatar_url = null,
      last_seen_privacy = 'nobody',
      status = null,
      city = null,
      birthday = null,
      links = '{}'::jsonb,
      show_extra = false,
      phone_privacy = 'nobody',
      deleted_at = coalesce(public.profiles.deleted_at, now());

  delete from public.user_private_phones where user_id = old.id;
  delete from public.user_contacts where owner_id = old.id or contact_id = old.id;
  delete from public.profile_visits where viewer_id = old.id or profile_id = old.id;
  delete from public.user_blocks where blocker = old.id or blocked = old.id;

  return old;
end;
$function$;

revoke all on function public.tombstone_deleted_auth_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_deleted_tombstone on auth.users;
create trigger on_auth_user_deleted_tombstone
after delete on auth.users
for each row execute function public.tombstone_deleted_auth_user();

create or replace function public.keep_deleted_profile_tombstone()
returns trigger
language plpgsql
set search_path = ''
as $function$
declare
  allow_tombstone boolean := coalesce(
    current_setting('app.allow_profile_tombstone', true),
    ''
  ) = 'on';
begin
  if old.deleted_at is null and new.deleted_at is not null and not allow_tombstone then
    new.deleted_at := null;
  end if;

  if old.deleted_at is not null then
    new.deleted_at := old.deleted_at;
    new.display_name := 'Пользователь удалён';
    new.username := old.username;
    new.bio := null;
    new.allow_dm := 'nobody';
    new.avatar_url := null;
    new.last_seen_privacy := 'nobody';
    new.status := null;
    new.city := null;
    new.birthday := null;
    new.links := '{}'::jsonb;
    new.show_extra := false;
    new.phone_privacy := 'nobody';
  end if;
  return new;
end;
$function$;

drop trigger if exists profiles_keep_deleted_tombstone on public.profiles;
create trigger profiles_keep_deleted_tombstone
before update on public.profiles
for each row execute function public.keep_deleted_profile_tombstone();

-- Existing sessions also lose application access as soon as the profile is tombstoned.
create or replace function public.can_use()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select coalesce((
           select not banned and deleted_at is null
           from public.profiles
           where id = auth.uid()
         ), false)
     and (public.is_admin()
          or not coalesce((select maintenance from public.app_settings where id = 1), false));
$function$;

-- Backfill any profiles already left orphaned by older account deletions.
update public.profiles p
set display_name = 'Пользователь удалён',
    username = 'deleted_' || left(replace(p.id::text, '-', ''), 16),
    bio = null,
    allow_dm = 'nobody',
    avatar_url = null,
    last_seen_privacy = 'nobody',
    status = null,
    city = null,
    birthday = null,
    links = '{}'::jsonb,
    show_extra = false,
    phone_privacy = 'nobody',
    deleted_at = coalesce(p.deleted_at, now())
where not exists (select 1 from auth.users u where u.id = p.id);
