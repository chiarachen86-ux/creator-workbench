-- Execute once in the project's SQL Editor. No private user data is included.
begin;
create table if not exists public.creator_workbenches (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  version bigint not null default 1 check (version > 0),
  updated_at timestamptz not null default now(),
  constraint creator_workbench_shape check (
    jsonb_typeof(payload) = 'object' and
    jsonb_typeof(payload->'assets') = 'array' and
    jsonb_typeof(payload->'topics') = 'array' and
    jsonb_typeof(payload->'drafts') = 'array' and
    jsonb_typeof(payload->'posts') = 'array' and
    jsonb_typeof(payload->'metrics') = 'array' and
    jsonb_typeof(payload->'customers') = 'array'
  )
);
alter table public.creator_workbenches enable row level security;
revoke all on public.creator_workbenches from anon, authenticated;
grant select on public.creator_workbenches to authenticated;
drop policy if exists creator_workbench_read_own on public.creator_workbenches;
create policy creator_workbench_read_own on public.creator_workbenches
  for select to authenticated using ((select auth.uid()) = user_id);

-- Only this narrow function may write; it checks ownership and the last version.
create or replace function public.save_creator_workbench(expected_version bigint, new_payload jsonb)
returns bigint language plpgsql security definer set search_path = '' as $$
declare
  caller uuid := auth.uid();
  saved_version bigint;
  list_name text;
begin
  if caller is null then raise exception 'LOGIN_REQUIRED'; end if;
  if expected_version is null or expected_version < 0 then raise exception 'INVALID_VERSION'; end if;
  if new_payload is null or jsonb_typeof(new_payload) <> 'object'
     or octet_length(new_payload::text) > 10485760 then
    raise exception 'INVALID_PAYLOAD';
  end if;
  foreach list_name in array array['assets','topics','drafts','posts','metrics','customers'] loop
    if jsonb_typeof(new_payload->list_name) is distinct from 'array' then
      raise exception 'INVALID_PAYLOAD';
    end if;
  end loop;
  if expected_version = 0 then
    insert into public.creator_workbenches(user_id, payload, version)
      values(caller, new_payload, 1)
      on conflict (user_id) do nothing returning version into saved_version;
  else
    update public.creator_workbenches
      set payload = new_payload, version = version + 1, updated_at = now()
      where user_id = caller and version = expected_version
      returning version into saved_version;
  end if;
  if saved_version is null then raise exception 'VERSION_CONFLICT'; end if;
  return saved_version;
end;
$$;
revoke all on function public.save_creator_workbench(bigint,jsonb) from public, anon;
grant execute on function public.save_creator_workbench(bigint,jsonb) to authenticated;
commit;
