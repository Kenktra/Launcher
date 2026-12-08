-- GameLauncher personal launcher — Supabase schema
-- The community/catalogue/studio/admin model is intentionally absent.
-- No local file paths, executables or launch arguments are stored here.

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Profiles
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  pseudo text not null,
  display_name text not null default '',
  bio text not null default '',
  avatar_url text,
  library_visibility text not null default 'friends'
    check (library_visibility in ('public', 'friends', 'private')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_pseudo_normalized check (pseudo = lower(pseudo)),
  constraint profiles_pseudo_format check (pseudo ~ '^[a-z0-9][a-z0-9_.-]{2,31}$'),
  constraint profiles_display_name_length check (char_length(display_name) between 1 and 60),
  constraint profiles_bio_length check (char_length(bio) <= 500)
);

create unique index profiles_pseudo_key on public.profiles (pseudo);

-- ---------------------------------------------------------------------------
-- Devices
-- ---------------------------------------------------------------------------

create table public.devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  device_key text not null,
  name text not null,
  platform text not null
    check (platform in ('windows', 'macos', 'linux', 'android', 'ios', 'unknown')),
  app_version text,
  last_seen_at timestamptz not null default now(),
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  constraint devices_key_length check (char_length(device_key) between 8 and 128),
  constraint devices_name_length check (char_length(name) between 1 and 80),
  constraint devices_app_version_length check (app_version is null or char_length(app_version) <= 40),
  unique (user_id, device_key)
);

create index devices_user_id_idx on public.devices (user_id);
create index devices_last_seen_idx on public.devices (user_id, last_seen_at desc);

-- ---------------------------------------------------------------------------
-- Games
-- ---------------------------------------------------------------------------

create table public.games (
  id uuid primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  device_id uuid not null references public.devices (id) on delete cascade,
  title text not null,
  platform text not null
    check (platform in ('windows', 'macos', 'linux', 'android', 'ios', 'unknown')),
  favorite boolean not null default false,
  playtime_seconds bigint not null default 0 check (playtime_seconds >= 0),
  external_id text,
  metadata jsonb not null default '{}'::jsonb,
  cover_path text,
  added_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0 check (revision >= 0),
  constraint games_title_length check (char_length(title) between 1 and 200),
  constraint games_external_id_length check (external_id is null or char_length(external_id) <= 200),
  constraint games_metadata_object check (jsonb_typeof(metadata) = 'object'),
  constraint games_metadata_size check (pg_column_size(metadata) <= 16384),
  constraint games_metadata_no_paths check (
    not (
      metadata ? 'path'
      or metadata ? 'filePath'
      or metadata ? 'file_path'
      or metadata ? 'executable'
      or metadata ? 'exe'
      or metadata ? 'args'
      or metadata ? 'arguments'
      or metadata ? 'argv'
      or metadata ? 'workdir'
      or metadata ? 'work_dir'
      or metadata ? 'workingDirectory'
      or metadata ? 'working_directory'
      or metadata ? 'installPath'
      or metadata ? 'install_path'
      or metadata ? 'launchArgs'
      or metadata ? 'launch_args'
      or metadata ? 'target'
      or metadata ? 'shortcut'
      or metadata ? 'command'
      or metadata ? 'cmd'
    )
  ),
  constraint games_cover_path_format check (
    cover_path is null or cover_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.(webp|jpg|jpeg|png)$'
  )
);

create index games_user_updated_idx on public.games (user_id, updated_at desc);
create index games_device_idx on public.games (device_id);
create index games_user_title_idx on public.games (user_id, title);

-- ---------------------------------------------------------------------------
-- Friendships and blocks
-- ---------------------------------------------------------------------------

create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending'
    check (status in ('pending', 'accepted', 'declined', 'blocked')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint friendships_not_self check (requester_id <> addressee_id)
);

create unique index friendships_pair_key
  on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_requester_idx on public.friendships (requester_id, status);
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.blocks (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  constraint blocks_not_self check (blocker_id <> blocked_id)
);

create index blocks_blocked_idx on public.blocks (blocked_id);

-- ---------------------------------------------------------------------------
-- Settings, recovery and rate limiting
-- ---------------------------------------------------------------------------

create table public.user_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme_id text not null default 'neutral-gray',
  reduced_motion boolean not null default false,
  performance_mode boolean not null default false,
  sync_enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint user_settings_theme_length check (char_length(theme_id) between 1 and 64)
);

create table public.recovery_codes (
  user_id uuid primary key references auth.users (id) on delete cascade,
  code_hash text not null,
  salt text not null,
  attempts integer not null default 0 check (attempts >= 0),
  locked_until timestamptz,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rate_limits (
  key text not null,
  window_start timestamptz not null,
  count integer not null default 0 check (count >= 0),
  primary key (key, window_start)
);

create index rate_limits_window_idx on public.rate_limits (window_start);

-- ---------------------------------------------------------------------------
-- Per-device curation snapshots (bans / ignored), read-only on other devices
-- ---------------------------------------------------------------------------

create table public.curation_snapshots (
  device_id uuid primary key references public.devices (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  bans jsonb not null default '[]'::jsonb,
  ignored jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  constraint curation_bans_array check (jsonb_typeof(bans) = 'array'),
  constraint curation_ignored_array check (jsonb_typeof(ignored) = 'array'),
  constraint curation_bans_length check (jsonb_array_length(bans) <= 5000),
  constraint curation_ignored_length check (jsonb_array_length(ignored) <= 5000),
  constraint curation_bans_size check (pg_column_size(bans) <= 1048576),
  constraint curation_ignored_size check (pg_column_size(ignored) <= 1048576)
);

create index curation_snapshots_user_idx on public.curation_snapshots (user_id);

-- ---------------------------------------------------------------------------
-- updated_at trigger
-- ---------------------------------------------------------------------------

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute function public.touch_updated_at();

create trigger games_touch_updated_at
  before update on public.games
  for each row execute function public.touch_updated_at();

create trigger friendships_touch_updated_at
  before update on public.friendships
  for each row execute function public.touch_updated_at();

create trigger user_settings_touch_updated_at
  before update on public.user_settings
  for each row execute function public.touch_updated_at();

create trigger curation_snapshots_touch_updated_at
  before update on public.curation_snapshots
  for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------------
-- New auth user -> profile, default settings, recovery code
-- ---------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_pseudo text;
  v_display_name text;
begin
  v_pseudo := lower(coalesce(new.raw_user_meta_data ->> 'pseudo', 'user_' || substr(replace(new.id::text, '-', ''), 1, 12)));
  v_display_name := left(coalesce(new.raw_user_meta_data ->> 'display_name', v_pseudo), 60);

  insert into public.profiles (id, pseudo, display_name)
  values (new.id, v_pseudo, v_display_name)
  on conflict (id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  if new.raw_user_meta_data ? 'recovery_hash' and new.raw_user_meta_data ? 'recovery_salt' then
    insert into public.recovery_codes (user_id, code_hash, salt)
    values (
      new.id,
      new.raw_user_meta_data ->> 'recovery_hash',
      new.raw_user_meta_data ->> 'recovery_salt'
    )
    on conflict (user_id) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
