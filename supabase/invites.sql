-- LockIn Invites (premium AI invitations). Safe to run more than once.
-- Applied automatically by .github/workflows/supabase.yml, or paste into Supabase > SQL Editor > Run.
-- Tables are locked (RLS on, no policies). The website only calls the functions at the bottom.
-- The AI painting server (edge functions) uses the service role and writes themes directly.

create extension if not exists pgcrypto with schema extensions;

-- AI-painted theme kits: background painting, envelope, opening video, looping video, ornaments.
create table if not exists public.themes (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Custom theme' check (char_length(name) <= 60),
  occasion text not null default 'wedding' check (char_length(occasion) <= 30),
  prompt text not null default '' check (char_length(prompt) <= 600),
  tone text not null default 'light' check (tone in ('light','dark')),
  palette jsonb not null default '{}'::jsonb,
  status text not null default 'queued' check (status in ('queued','painting','animating','ready','failed')),
  assets jsonb not null default '{}'::jsonb,
  jobs jsonb not null default '{}'::jsonb,
  error text,
  is_public boolean not null default false,
  sort int not null default 100,
  locked_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invites (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  host_token_hash text not null,
  theme_id uuid references public.themes(id) on delete set null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.invite_rsvps (
  id uuid primary key default gen_random_uuid(),
  invite_id uuid not null references public.invites(id) on delete cascade,
  guest_token_hash text not null,
  guest_ref int,
  name text not null check (char_length(name) between 1 and 80),
  phone text not null default '' check (char_length(phone) <= 30),
  email text not null default '' check (char_length(email) <= 120),
  attending boolean not null,
  party_size int not null default 1 check (party_size between 0 and 20),
  diet text[] not null default '{}',
  diet_other text not null default '' check (char_length(diet_other) <= 200),
  meal text not null default '' check (char_length(meal) <= 80),
  song text not null default '' check (char_length(song) <= 120),
  answer text not null default '' check (char_length(answer) <= 500),
  note text not null default '' check (char_length(note) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (invite_id, guest_token_hash)
);

-- cost guard for the AI painter
create table if not exists public.gen_usage (
  day date not null,
  who text not null,
  count int not null default 0,
  primary key (day, who)
);

create index if not exists invite_rsvps_invite_idx on public.invite_rsvps(invite_id);
create index if not exists themes_public_idx on public.themes(is_public, status, sort);

alter table public.themes enable row level security;
alter table public.invites enable row level security;
alter table public.invite_rsvps enable row level security;
alter table public.gen_usage enable row level security;
revoke all on public.themes, public.invites, public.invite_rsvps, public.gen_usage from anon, authenticated;

-- public bucket for painted theme files
insert into storage.buckets (id, name, public) values ('lockin-themes', 'lockin-themes', true)
on conflict (id) do update set public = true;

-- helpers (_hash and _clean come from schema.sql; recreated here so this file stands alone)
create or replace function public._hash(t text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(t,''), 'sha256'), 'hex')
$$;
create or replace function public._clean(t text, maxlen int) returns text
language sql immutable as $$
  select left(btrim(regexp_replace(coalesce(t,''), '\s+', ' ', 'g')), maxlen)
$$;

create or replace function public._theme_json(t public.themes) returns jsonb
language sql stable as $$
  select case when t.id is null then null else jsonb_build_object(
    'id', t.id, 'name', t.name, 'occasion', t.occasion, 'tone', t.tone, 'palette', t.palette,
    'status', t.status, 'assets', t.assets, 'error', t.error) end
$$;

create or replace function public._invite_by_slug(p_slug text) returns public.invites
language plpgsql stable set search_path = public as $$
declare i public.invites;
begin
  select * into i from public.invites where slug = lower(p_slug);
  if not found then raise exception 'Invitation not found' using errcode = 'P0002'; end if;
  return i;
end $$;

create or replace function public._check_invite_data(p jsonb) returns jsonb
language plpgsql immutable as $$
begin
  if p is null or jsonb_typeof(p) <> 'object' then raise exception 'Bad invitation data'; end if;
  if length(p::text) > 60000 then raise exception 'Your invitation has too much text. Please shorten it.'; end if;
  if public._clean(p->>'names', 120) = '' then raise exception 'Add the names on your invitation'; end if;
  return p;
end $$;

-- public API ---------------------------------------------------------------

create or replace function public.list_themes(p_occasion text default null) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(public._theme_json(t) order by (t.occasion = coalesce(p_occasion,'')) desc, t.sort, t.created_at), '[]'::jsonb)
  from public.themes t where t.is_public and t.status = 'ready'
$$;

create or replace function public.get_theme(p_id uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select public._theme_json(t) from public.themes t where t.id = p_id
$$;

create or replace function public.create_invite(p jsonb, p_theme uuid default null) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare v_slug text; v_token text; i int;
  alphabet constant text := 'abcdefghjkmnpqrstuvwxyz23456789';
begin
  perform public._check_invite_data(p);
  if (select count(*) from public.invites where created_at > now() - interval '1 hour') > 300 then
    raise exception 'Too many new invitations right now. Try again soon.';
  end if;
  loop
    v_slug := '';
    for i in 1..8 loop
      v_slug := v_slug || substr(alphabet, 1 + (get_byte(extensions.gen_random_bytes(1), 0) % length(alphabet)), 1);
    end loop;
    exit when not exists (select 1 from public.invites where slug = v_slug);
  end loop;
  v_token := encode(extensions.gen_random_bytes(18), 'hex');
  insert into public.invites(slug, host_token_hash, theme_id, data)
  values (v_slug, public._hash(v_token), p_theme, p);
  return jsonb_build_object('slug', v_slug, 'host_token', v_token);
end $$;

create or replace function public.update_invite(p_slug text, p_host_token text, p jsonb, p_theme uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invites;
begin
  i := public._invite_by_slug(p_slug);
  if i.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  perform public._check_invite_data(p);
  update public.invites set data = p, theme_id = coalesce(p_theme, theme_id), updated_at = now() where id = i.id;
  return jsonb_build_object('ok', true, 'slug', i.slug);
end $$;

drop function if exists public.get_invite(text, text);
create or replace function public.get_invite(p_slug text, p_guest_token text default null, p_guest_ref int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invites; t public.themes; v_me jsonb; v_guest jsonb;
begin
  i := public._invite_by_slug(p_slug);
  select * into t from public.themes where id = i.theme_id;
  select to_jsonb(r) into v_me from (
    select name, attending, party_size, diet, diet_other, meal, song, answer, note
    from public.invite_rsvps where invite_id = i.id and guest_token_hash = public._hash(coalesce(p_guest_token, '-'))
  ) r;
  return jsonb_build_object(
    'slug', i.slug,
    'data', i.data - 'guests',
    'guest', case when p_guest_ref is null then null else i.data->'guests'->p_guest_ref end,
    'theme', public._theme_json(t),
    'me', v_me,
    'going', (select coalesce(sum(party_size), 0) from public.invite_rsvps where invite_id = i.id and attending)
  );
end $$;

create or replace function public.invite_rsvp(p_slug text, p_guest_token text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invites; v_name text := public._clean(p->>'name', 80); v_att boolean;
  v_max int; v_diet text[];
begin
  i := public._invite_by_slug(p_slug);
  if coalesce(length(p_guest_token), 0) < 16 then raise exception 'Please refresh the page and try again'; end if;
  if v_name = '' then raise exception 'Please add your name'; end if;
  -- replies close at the end of the rsvp_by day in the event's time zone (Melbourne unless data.tz names a known zone)
  if coalesce(i.data->>'rsvp_by', '') ~ '^\d{4}-\d{2}-\d{2}$' and now() >= (((i.data->>'rsvp_by')::date + 1)::timestamp
       at time zone coalesce((select name from pg_timezone_names where name = i.data->>'tz' limit 1), 'Australia/Melbourne')) then
    raise exception 'Replies have closed';
  end if;
  v_att := coalesce((p->>'attending')::boolean, false);
  v_max := greatest(1, least(20, coalesce((i.data->'rsvp'->>'max_guests')::int, 10)));
  if (select count(*) from public.invite_rsvps where invite_id = i.id) >= 2000 then raise exception 'This invitation has reached its reply limit'; end if;
  select coalesce(array_agg(public._clean(x, 40)), '{}') into v_diet
    from (select jsonb_array_elements_text(case when jsonb_typeof(p->'diet') = 'array' then p->'diet' else '[]'::jsonb end) x limit 12) d;
  insert into public.invite_rsvps(invite_id, guest_token_hash, guest_ref, name, phone, email, attending, party_size, diet, diet_other, meal, song, answer, note)
  values (i.id, public._hash(p_guest_token), nullif(p->>'guest_ref','')::int, v_name,
    public._clean(p->>'phone', 30), public._clean(p->>'email', 120), v_att,
    case when v_att then greatest(1, least(v_max, coalesce((p->>'party_size')::int, 1))) else 0 end,
    v_diet, public._clean(p->>'diet_other', 200), public._clean(p->>'meal', 80),
    public._clean(p->>'song', 120), left(btrim(coalesce(p->>'answer','')), 500), left(btrim(coalesce(p->>'note','')), 500))
  on conflict (invite_id, guest_token_hash) do update set
    guest_ref = excluded.guest_ref, name = excluded.name, phone = excluded.phone, email = excluded.email,
    attending = excluded.attending, party_size = excluded.party_size, diet = excluded.diet, diet_other = excluded.diet_other,
    meal = excluded.meal, song = excluded.song, answer = excluded.answer, note = excluded.note, updated_at = now();
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.host_invite(p_slug text, p_host_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invites; t public.themes;
begin
  i := public._invite_by_slug(p_slug);
  if i.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  select * into t from public.themes where id = i.theme_id;
  return jsonb_build_object(
    'slug', i.slug, 'data', i.data, 'theme', public._theme_json(t), 'theme_id', i.theme_id,
    'rsvps', coalesce((select jsonb_agg(jsonb_build_object(
      'name', name, 'phone', phone, 'email', email, 'attending', attending, 'party_size', party_size,
      'diet', diet, 'diet_other', diet_other, 'meal', meal, 'song', song, 'answer', answer, 'note', note,
      'guest_ref', guest_ref, 'updated_at', updated_at) order by updated_at desc)
      from public.invite_rsvps where invite_id = i.id), '[]'::jsonb)
  );
end $$;

create or replace function public.delete_invite(p_slug text, p_host_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i public.invites;
begin
  i := public._invite_by_slug(p_slug);
  if i.host_token_hash <> public._hash(p_host_token) then raise exception 'Only the host can do that'; end if;
  delete from public.invites where id = i.id;
  return jsonb_build_object('ok', true);
end $$;

-- Painter cost guard, called by the edge function with the service role only.
create or replace function public.bump_gen_usage(p_who text, p_limit int, p_global_limit int) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int; g int;
begin
  insert into public.gen_usage(day, who, count) values (current_date, '*', 0) on conflict do nothing;
  insert into public.gen_usage(day, who, count) values (current_date, p_who, 0) on conflict do nothing;
  select count into g from public.gen_usage where day = current_date and who = '*' for update;
  select count into n from public.gen_usage where day = current_date and who = p_who for update;
  if g >= p_global_limit or n >= p_limit then return false; end if;
  update public.gen_usage set count = count + 1 where day = current_date and who in ('*', p_who);
  return true;
end $$;

revoke execute on function public.bump_gen_usage(text, int, int) from public, anon, authenticated;
revoke execute on function public._check_invite_data(jsonb) from public, anon, authenticated;
revoke execute on function public._invite_by_slug(text) from public, anon, authenticated;
revoke execute on function public._theme_json(public.themes) from public, anon, authenticated;
grant execute on function public.bump_gen_usage(text, int, int) to service_role;
grant execute on function public.list_themes(text) to anon, authenticated;
grant execute on function public.get_theme(uuid) to anon, authenticated;
grant execute on function public.create_invite(jsonb, uuid) to anon, authenticated;
grant execute on function public.update_invite(text, text, jsonb, uuid) to anon, authenticated;
grant execute on function public.get_invite(text, text, int) to anon, authenticated;
grant execute on function public.invite_rsvp(text, text, jsonb) to anon, authenticated;
grant execute on function public.host_invite(text, text) to anon, authenticated;
grant execute on function public.delete_invite(text, text) to anon, authenticated;
