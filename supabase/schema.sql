-- LockIn database. Paste this whole file into Supabase > SQL Editor > Run.
-- No logins: hosts get a secret host link, guests get a private token in their browser/app.
-- Tables are locked (RLS on, no policies). Everything goes through the functions below,
-- which only ever return first names and never phone numbers or tokens.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  host_token_hash text not null,
  host_name text not null check (char_length(host_name) between 1 and 40),
  title text not null check (char_length(title) between 1 and 80),
  details text not null default '' check (char_length(details) <= 1000),
  starts_at timestamptz not null,
  location text not null default '' check (char_length(location) <= 160),
  theme text not null default 'bbq' check (char_length(theme) <= 20),
  rsvp_style text not null default 'aussie' check (rsvp_style in ('aussie','classic')),
  chip_in text not null default '' check (char_length(chip_in) <= 120),
  sweep_enabled boolean not null default false,
  sweep jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.rsvps (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  guest_token_hash text not null,
  name text not null check (char_length(name) between 1 and 40),
  status text not null check (status in ('going','maybe','no')),
  plus_ones int not null default 0 check (plus_ones between 0 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (event_id, guest_token_hash)
);

create table if not exists public.items (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  position int not null default 0,
  claimed_by text,
  claimed_token_hash text
);

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  event_id uuid not null references public.events(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  body text not null check (char_length(body) between 1 and 280),
  created_at timestamptz not null default now()
);

create index if not exists rsvps_event_idx on public.rsvps(event_id);
create index if not exists items_event_idx on public.items(event_id);
create index if not exists comments_event_idx on public.comments(event_id, created_at);

alter table public.events enable row level security;
alter table public.rsvps enable row level security;
alter table public.items enable row level security;
alter table public.comments enable row level security;
revoke all on public.events, public.rsvps, public.items, public.comments from anon, authenticated;

-- helpers ---------------------------------------------------------------

create or replace function public._hash(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(t,''), 'sha256'), 'hex')
$$;

create or replace function public._clean(t text, maxlen int) returns text
language sql immutable as $$
  select left(btrim(regexp_replace(coalesce(t,''), '\s+', ' ', 'g')), maxlen)
$$;

create or replace function public._event_by_slug(p_slug text) returns public.events
language plpgsql stable set search_path = public as $$
declare e public.events;
begin
  select * into e from public.events where slug = lower(p_slug);
  if not found then raise exception 'Event not found' using errcode = 'P0002'; end if;
  return e;
end $$;

create or replace function public._apply_items(p_event uuid, p_items jsonb) returns void
language plpgsql set search_path = public as $$
declare it text; n int := 0;
begin
  if p_items is null or jsonb_typeof(p_items) <> 'array' then return; end if;
  select coalesce(max(position), 0) into n from public.items where event_id = p_event;
  for it in select jsonb_array_elements_text(p_items) loop
    it := public._clean(it, 40);
    continue when it = '' or exists (select 1 from public.items where event_id = p_event and lower(name) = lower(it));
    exit when (select count(*) from public.items where event_id = p_event) >= 30;
    n := n + 1;
    insert into public.items(event_id, name, position) values (p_event, it, n);
  end loop;
end $$;

-- public API ------------------------------------------------------------

create or replace function public.create_event(p jsonb) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_slug text; v_token text; v_id uuid;
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
  i int;
begin
  if public._clean(p->>'title', 80) = '' then raise exception 'Give your event a name'; end if;
  if public._clean(p->>'host_name', 40) = '' then raise exception 'Add your name'; end if;
  loop
    v_slug := '';
    for i in 1..7 loop
      v_slug := v_slug || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.events where slug = v_slug);
  end loop;
  v_token := encode(extensions.gen_random_bytes(18), 'hex');
  insert into public.events(slug, host_token_hash, host_name, title, details, starts_at, location, theme, rsvp_style, chip_in, sweep_enabled)
  values (
    v_slug, public._hash(v_token),
    public._clean(p->>'host_name', 40),
    public._clean(p->>'title', 80),
    left(btrim(coalesce(p->>'details','')), 1000),
    (p->>'starts_at')::timestamptz,
    public._clean(p->>'location', 160),
    coalesce(nullif(public._clean(p->>'theme', 20), ''), 'bbq'),
    case when p->>'rsvp_style' = 'classic' then 'classic' else 'aussie' end,
    public._clean(p->>'chip_in', 120),
    coalesce((p->>'sweep_enabled')::boolean, false)
  ) returning id into v_id;
  perform public._apply_items(v_id, p->'items');
  -- the host is going to their own party (stored against their device's guest token)
  if coalesce(length(p->>'guest_token'), 0) >= 16 then
    insert into public.rsvps(event_id, guest_token_hash, name, status)
    values (v_id, public._hash(p->>'guest_token'), public._clean(p->>'host_name', 40), 'going');
  end if;
  return jsonb_build_object('slug', v_slug, 'host_token', v_token);
end $$;

create or replace function public.get_event(p_slug text, p_guest_token text default null, p_host_token text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events; v_is_host boolean; v_me jsonb;
begin
  e := public._event_by_slug(p_slug);
  v_is_host := p_host_token is not null and e.host_token_hash = public._hash(p_host_token);
  select to_jsonb(r) into v_me from (
    select name, status, plus_ones from public.rsvps
    where event_id = e.id and guest_token_hash = public._hash(coalesce(p_guest_token, '-'))
  ) r;
  return jsonb_build_object(
    'slug', e.slug, 'title', e.title, 'host_name', e.host_name, 'details', e.details,
    'starts_at', e.starts_at, 'location', e.location, 'theme', e.theme,
    'rsvp_style', e.rsvp_style, 'chip_in', e.chip_in,
    'sweep_enabled', e.sweep_enabled, 'sweep', e.sweep,
    'is_host', v_is_host, 'me', v_me,
    'counts', (select jsonb_build_object(
        'going', coalesce(sum(1 + plus_ones) filter (where status = 'going'), 0),
        'maybe', count(*) filter (where status = 'maybe'),
        'no', count(*) filter (where status = 'no'))
      from public.rsvps where event_id = e.id),
    'guests', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'status', status, 'plus_ones', plus_ones) order by created_at)
      from public.rsvps where event_id = e.id), '[]'::jsonb),
    'items', coalesce((select jsonb_agg(jsonb_build_object(
        'id', id, 'name', name, 'claimed_by', claimed_by,
        'mine', claimed_token_hash is not null and claimed_token_hash = public._hash(coalesce(p_guest_token, '-'))
      ) order by position) from public.items where event_id = e.id), '[]'::jsonb),
    'comments', coalesce((select jsonb_agg(jsonb_build_object('name', name, 'body', body, 'created_at', created_at) order by created_at)
      from (select * from public.comments where event_id = e.id order by created_at desc limit 100) c), '[]'::jsonb)
  );
end $$;

create or replace function public.rsvp(p_slug text, p_guest_token text, p_name text, p_status text, p_plus_ones int default 0)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events; v_name text := public._clean(p_name, 40);
begin
  e := public._event_by_slug(p_slug);
  if coalesce(length(p_guest_token), 0) < 16 then raise exception 'Bad guest token'; end if;
  if v_name = '' then raise exception 'Add your name'; end if;
  if p_status not in ('going','maybe','no') then raise exception 'Bad status'; end if;
  if (select count(*) from public.rsvps where event_id = e.id) >= 500 then raise exception 'This event is full'; end if;
  insert into public.rsvps(event_id, guest_token_hash, name, status, plus_ones)
  values (e.id, public._hash(p_guest_token), v_name, p_status, greatest(0, least(5, coalesce(p_plus_ones, 0))))
  on conflict (event_id, guest_token_hash) do update
    set name = excluded.name, status = excluded.status, plus_ones = excluded.plus_ones, updated_at = now();
  return public.get_event(p_slug, p_guest_token);
end $$;

create or replace function public.claim_item(p_slug text, p_guest_token text, p_item uuid, p_name text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events; it public.items; v_hash text := public._hash(p_guest_token);
begin
  e := public._event_by_slug(p_slug);
  if coalesce(length(p_guest_token), 0) < 16 then raise exception 'Bad guest token'; end if;
  select * into it from public.items where id = p_item and event_id = e.id for update;
  if not found then raise exception 'Item not found'; end if;
  if it.claimed_token_hash is null then
    if public._clean(p_name, 40) = '' then raise exception 'Add your name first'; end if;
    update public.items set claimed_by = public._clean(p_name, 40), claimed_token_hash = v_hash where id = it.id;
  elsif it.claimed_token_hash = v_hash then
    update public.items set claimed_by = null, claimed_token_hash = null where id = it.id;
  else
    raise exception '% is already bringing that', it.claimed_by;
  end if;
  return public.get_event(p_slug, p_guest_token);
end $$;

create or replace function public.add_comment(p_slug text, p_name text, p_body text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  e := public._event_by_slug(p_slug);
  if public._clean(p_name, 40) = '' or btrim(coalesce(p_body, '')) = '' then raise exception 'Add your name and a message'; end if;
  if (select count(*) from public.comments where event_id = e.id) >= 500 then raise exception 'The wall is full'; end if;
  insert into public.comments(event_id, name, body) values (e.id, public._clean(p_name, 40), left(btrim(p_body), 280));
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.update_event(p_slug text, p_host_token text, p jsonb)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  e := public._event_by_slug(p_slug);
  if e.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  update public.events set
    title = coalesce(nullif(public._clean(p->>'title', 80), ''), title),
    details = case when p ? 'details' then left(btrim(p->>'details'), 1000) else details end,
    starts_at = coalesce((p->>'starts_at')::timestamptz, starts_at),
    location = case when p ? 'location' then public._clean(p->>'location', 160) else location end,
    theme = coalesce(nullif(public._clean(p->>'theme', 20), ''), theme),
    chip_in = case when p ? 'chip_in' then public._clean(p->>'chip_in', 120) else chip_in end,
    sweep_enabled = coalesce((p->>'sweep_enabled')::boolean, sweep_enabled)
  where id = e.id;
  perform public._apply_items(e.id, p->'items');
  if p ? 'remove_item' then
    delete from public.items where event_id = e.id and id = (p->>'remove_item')::uuid;
  end if;
  return public.get_event(p_slug, null, p_host_token);
end $$;

-- Melbourne Cup style sweep: shuffles runner numbers and deals them out to everyone going.
create or replace function public.draw_sweep(p_slug text, p_host_token text, p_runners int default 24)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events; v_names text[]; v_nums int[]; v_result jsonb := '[]'::jsonb; i int; n int;
begin
  e := public._event_by_slug(p_slug);
  if e.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  n := greatest(2, least(40, coalesce(p_runners, 24)));
  select array_agg(name order by random()) into v_names from public.rsvps where event_id = e.id and status = 'going';
  if v_names is null then raise exception 'Nobody has locked in yet'; end if;
  select array_agg(g order by random()) into v_nums from generate_series(1, n) g;
  for i in 1..n loop
    v_result := v_result || jsonb_build_object('runner', v_nums[i], 'name', v_names[1 + ((i - 1) % array_length(v_names, 1))]);
  end loop;
  update public.events set sweep = jsonb_build_object('drawn_at', now(), 'runners', n,
    'picks', (select jsonb_agg(x order by (x->>'runner')::int) from jsonb_array_elements(v_result) x))
  where id = e.id;
  return public.get_event(p_slug, null, p_host_token);
end $$;

create or replace function public.delete_event(p_slug text, p_host_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare e public.events;
begin
  e := public._event_by_slug(p_slug);
  if e.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  delete from public.events where id = e.id;
  return jsonb_build_object('ok', true);
end $$;

-- Only the public API is callable from the website and app.
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_event(jsonb) to anon, authenticated;
grant execute on function public.get_event(text, text, text) to anon, authenticated;
grant execute on function public.rsvp(text, text, text, text, int) to anon, authenticated;
grant execute on function public.claim_item(text, text, uuid, text) to anon, authenticated;
grant execute on function public.add_comment(text, text, text) to anon, authenticated;
grant execute on function public.update_event(text, text, jsonb) to anon, authenticated;
grant execute on function public.draw_sweep(text, text, int) to anon, authenticated;
grant execute on function public.delete_event(text, text) to anon, authenticated;
