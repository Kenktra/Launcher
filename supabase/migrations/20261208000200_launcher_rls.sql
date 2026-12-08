-- GameLauncher — RLS and SQL helpers
-- Mutations for launcher data go through Edge Functions using the service role.
-- Authenticated clients get read access only (plus their own profile update).

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.can_view_library(p_owner uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() is not null
    and p_owner is not null
    and (
      p_owner = auth.uid()
      or exists (
        select 1
        from public.profiles p
        where p.id = p_owner
          and p.library_visibility = 'public'
      )
      or exists (
        select 1
        from public.profiles p
        join public.friendships f
          on f.status = 'accepted'
         and (
           (f.requester_id = auth.uid() and f.addressee_id = p_owner)
           or (f.addressee_id = auth.uid() and f.requester_id = p_owner)
         )
        where p.id = p_owner
          and p.library_visibility = 'friends'
      )
    )
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p_owner)
         or (b.blocker_id = p_owner and b.blocked_id = auth.uid())
    );
$$;

revoke all on function public.can_view_library(uuid) from public, anon;
grant execute on function public.can_view_library(uuid) to authenticated, service_role;

create or replace function public.search_profiles(p_query text, p_limit integer default 20)
returns table (
  id uuid,
  pseudo text,
  display_name text,
  avatar_url text,
  library_visibility text
)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.pseudo, p.display_name, p.avatar_url, p.library_visibility
  from public.profiles p
  where auth.uid() is not null
    and p.id <> auth.uid()
    and char_length(btrim(coalesce(p_query, ''))) >= 2
    and (
      p.pseudo ilike '%' || btrim(p_query) || '%'
      or p.display_name ilike '%' || btrim(p_query) || '%'
    )
    and not exists (
      select 1
      from public.blocks b
      where (b.blocker_id = auth.uid() and b.blocked_id = p.id)
         or (b.blocker_id = p.id and b.blocked_id = auth.uid())
    )
  order by p.pseudo asc
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
$$;

revoke all on function public.search_profiles(text, integer) from public, anon;
grant execute on function public.search_profiles(text, integer) to authenticated, service_role;

create or replace function public.consume_rate_limit(
  p_key text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_window timestamptz;
  v_count integer;
begin
  if p_key is null or char_length(p_key) < 1 or char_length(p_key) > 200 then
    raise exception 'invalid_rate_limit_key';
  end if;
  if p_limit < 1 or p_window_seconds < 1 then
    raise exception 'invalid_rate_limit_parameters';
  end if;

  v_window := to_timestamp(
    floor(extract(epoch from clock_timestamp()) / p_window_seconds) * p_window_seconds
  );

  insert into public.rate_limits (key, window_start, count)
  values (p_key, v_window, 1)
  on conflict (key, window_start)
  do update set count = public.rate_limits.count + 1
  returning count into v_count;

  -- Opportunistic cleanup; does not affect the request.
  if random() < 0.01 then
    delete from public.rate_limits
    where window_start < clock_timestamp() - interval '2 days';
  end if;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_rate_limit(text, integer, integer)
  from public, anon, authenticated;
grant execute on function public.consume_rate_limit(text, integer, integer)
  to service_role;

-- Pseudo is immutable once the account exists.
create or replace function public.prevent_profile_pseudo_change()
returns trigger
language plpgsql
security invoker
set search_path = public
as $$
begin
  if new.pseudo is distinct from old.pseudo then
    raise exception 'pseudo_immutable';
  end if;
  return new;
end;
$$;

drop trigger if exists profiles_pseudo_immutable on public.profiles;
create trigger profiles_pseudo_immutable
  before update of pseudo on public.profiles
  for each row execute function public.prevent_profile_pseudo_change();

-- ---------------------------------------------------------------------------
-- Enable RLS
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.devices enable row level security;
alter table public.games enable row level security;
alter table public.friendships enable row level security;
alter table public.blocks enable row level security;
alter table public.user_settings enable row level security;
alter table public.recovery_codes enable row level security;
alter table public.rate_limits enable row level security;
alter table public.curation_snapshots enable row level security;

-- ---------------------------------------------------------------------------
-- Profiles: public read to authenticated, own update only
-- ---------------------------------------------------------------------------

create policy "profiles read authenticated"
  on public.profiles for select
  to authenticated
  using (true);

create policy "profiles update own"
  on public.profiles for update
  to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Devices: own read only (writes go through Edge Functions)
-- ---------------------------------------------------------------------------

create policy "devices read own"
  on public.devices for select
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Games: owner or visible shared library
-- ---------------------------------------------------------------------------

create policy "games read owner or shared"
  on public.games for select
  to authenticated
  using (
    user_id = auth.uid()
    or (deleted_at is null and public.can_view_library(user_id))
  );

-- ---------------------------------------------------------------------------
-- Friendships: participants can read
-- ---------------------------------------------------------------------------

create policy "friendships read participant"
  on public.friendships for select
  to authenticated
  using (requester_id = auth.uid() or addressee_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Blocks: the blocker can read their own block list
-- ---------------------------------------------------------------------------

create policy "blocks read own"
  on public.blocks for select
  to authenticated
  using (blocker_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Settings: own read only
-- ---------------------------------------------------------------------------

create policy "user_settings read own"
  on public.user_settings for select
  to authenticated
  using (user_id = auth.uid());

-- ---------------------------------------------------------------------------
-- Curation snapshots: own devices' snapshots are readable, never writable
-- directly (the owner device writes through the Edge Function).
-- ---------------------------------------------------------------------------

create policy "curation_snapshots read own"
  on public.curation_snapshots for select
  to authenticated
  using (user_id = auth.uid());

-- recovery_codes and rate_limits have RLS enabled and no policies:
-- only the service role (Edge Functions) can access them.

revoke all on public.recovery_codes from anon, authenticated;
revoke all on public.rate_limits from anon, authenticated;
