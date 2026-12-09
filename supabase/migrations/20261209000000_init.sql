-- Ivrit Daily: initial schema (spec: "Data model", "Privacy and security").
-- Learning data is keyed only by a random learner code. The mapping from sign-in
-- account to learner code lives in private.identities, which the API cannot read.

create extension if not exists vector with schema extensions;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------- identity mapping (locked down) ----------
create table private.identities (
  auth_user_id uuid primary key references auth.users (id) on delete cascade,
  learner_code uuid not null unique default gen_random_uuid(),
  created_at timestamptz not null default now()
);

create or replace function private.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into private.identities (auth_user_id) values (new.id) on conflict do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users for each row execute function private.handle_new_user();

-- The only way the app learns its own learner code.
create or replace function public.my_learner_code()
returns uuid language sql stable security definer set search_path = '' as $$
  select learner_code from private.identities where auth_user_id = auth.uid()
$$;
revoke all on function public.my_learner_code() from public, anon;
grant execute on function public.my_learner_code() to authenticated;

-- ---------- shared content ----------
create table public.language_packs (
  id text primary key,                 -- 'he'
  name text not null,
  direction text not null default 'rtl',
  level_params jsonb not null default '{}',
  tts_voices jsonb not null default '[]'
);

create table public.sources (
  id bigint generated always as identity primary key,
  pack_id text not null references public.language_packs (id),
  name text not null,
  feed_url text not null,
  kind text not null check (kind in ('news', 'culture', 'cuisine')),
  active boolean not null default true
);

create table public.source_items (
  id bigint generated always as identity primary key,
  source_id bigint not null references public.sources (id),
  url text not null unique,
  title text not null,
  summary text,
  published_at timestamptz,
  embedding extensions.vector(1024)
);

create table public.stories (
  id bigint generated always as identity primary key,
  pack_id text not null references public.language_packs (id),
  date date not null,
  category text not null check (category in ('news', 'culture', 'cuisine')),
  slot int not null,
  fact_sheet jsonb not null default '{}',
  source_item_ids bigint[] not null default '{}',
  status text not null default 'draft' check (status in ('draft', 'ready', 'extra', 'rejected')),
  unique (pack_id, date, category, slot)
);

create table public.lemmas (
  id bigint generated always as identity primary key,
  pack_id text not null references public.language_packs (id),
  lemma_plain text not null,
  lemma_nikud text not null,
  root text,
  pos text,
  freq_rank int,
  translit text,
  unique (pack_id, lemma_nikud, pos)
);

create table public.lemma_translations (
  lemma_id bigint not null references public.lemmas (id) on delete cascade,
  ui_lang text not null check (ui_lang in ('en', 'fr', 'es')),
  gloss text not null,
  primary key (lemma_id, ui_lang)
);

create table public.article_versions (
  id bigint generated always as identity primary key,
  story_id bigint not null references public.stories (id) on delete cascade,
  level numeric(3, 1) not null check (level between 1.0 and 8.5),
  owner_user_id uuid,                  -- learner code for personal rewrites, null when shared
  parent_version_id bigint references public.article_versions (id),
  title text not null,
  title_nikud text,
  body_plain text not null,
  body_nikud text not null,
  key_lemmas bigint[] not null default '{}',
  sources jsonb not null default '[]', -- [{name, url}] shown under the article
  audio jsonb not null default '{}',   -- {dalit: {audio_url, timings_url}, itamar: {...}}
  image_url text,
  prompt_version text,
  created_at timestamptz not null default now()
);
create index on public.article_versions (story_id, level) where owner_user_id is null;

create table public.tokens (
  version_id bigint not null references public.article_versions (id) on delete cascade,
  idx int not null,
  surface_plain text not null,
  surface_nikud text not null,
  prefix text,
  lemma_id bigint references public.lemmas (id),
  pos text,
  primary key (version_id, idx)
);

create table public.token_glosses (
  version_id bigint not null references public.article_versions (id) on delete cascade,
  idx int not null,
  ui_lang text not null check (ui_lang in ('en', 'fr', 'es')),
  gloss text not null,
  primary key (version_id, idx, ui_lang)
);

-- ---------- per learner (user_id = learner code) ----------
create table public.profiles (
  user_id uuid primary key,
  ui_lang text not null default 'en' check (ui_lang in ('en', 'fr', 'es')),
  pack_id text not null default 'he' references public.language_packs (id),
  level numeric(4, 2) not null default 1.0 check (level between 1.0 and 8.99),
  level_reading numeric(4, 2),
  level_listening numeric(4, 2),
  vocab_estimate int,
  self_reading int, self_speaking int, self_writing int,
  nikud_pref text not null default 'auto' check (nikud_pref in ('auto', 'on', 'off')),
  script_pref text not null default 'print' check (script_pref in ('print', 'cursive')),
  voice_pref text not null default 'dalit' check (voice_pref in ('dalit', 'itamar')),
  speed numeric(3, 2) not null default 1.0,
  daily_goal int not null default 3 check (daily_goal in (1, 3, 5)),
  reminder_time text,
  timezone text not null default 'UTC',
  onboarded boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.level_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  at timestamptz not null default now(),
  source text not null check (source in ('passive', 'feedback', 'calibration')),
  delta numeric(4, 2) not null,
  level_after numeric(4, 2) not null,
  version_id bigint references public.article_versions (id) on delete set null
);

create table public.daily_feeds (
  user_id uuid not null,
  date date not null,
  slot int not null,
  version_id bigint not null references public.article_versions (id) on delete cascade,
  status text not null default 'unread' check (status in ('unread', 'read')),
  primary key (user_id, date, slot)
);

create table public.reads (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  version_id bigint not null references public.article_versions (id) on delete cascade,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  audio_pct numeric(5, 2),
  taps int not null default 0,
  feedback text check (feedback in ('easy', 'right', 'hard'))
);

create table public.vault_words (
  user_id uuid not null,
  lemma_id bigint not null references public.lemmas (id),
  surface text not null,
  translation text,
  saved_from_version_id bigint references public.article_versions (id) on delete set null,
  sentence_idx int,
  status text not null default 'new' check (status in ('new', 'learning', 'known')),
  successes int not null default 0,
  interval_days int not null default 1,
  due_on date not null default current_date + 1,
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, lemma_id)
);

create table public.word_events (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  lemma_id bigint not null references public.lemmas (id),
  at timestamptz not null default now(),
  kind text not null check (kind in ('seen', 'lookup', 'crossword_solved', 'crossword_revealed'))
);

create table public.crosswords (
  user_id uuid not null,
  date date not null,
  grid jsonb not null,
  entries jsonb not null,
  fill jsonb not null default '{}',
  solved_at timestamptz,
  primary key (user_id, date)
);

create table public.streaks (
  user_id uuid primary key,
  current int not null default 0,
  longest int not null default 0,
  last_active_date date
);

-- ---------- row-level security ----------
do $$
declare t text;
begin
  -- shared content: readable by everyone, written only by the service role
  foreach t in array array['language_packs','sources','stories','lemmas','lemma_translations','tokens','token_glosses'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "read shared" on public.%I for select to anon, authenticated using (true)', t);
  end loop;
  alter table public.source_items enable row level security; -- pipeline only

  -- per-learner tables: own rows only
  foreach t in array array['profiles','level_events','daily_feeds','reads','vault_words','word_events','crosswords','streaks'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "own rows" on public.%I for all to authenticated using (user_id = (select public.my_learner_code())) with check (user_id = (select public.my_learner_code()))', t);
    execute format('create index if not exists %I on public.%I (user_id)', t || '_user_idx', t);
  end loop;
end $$;

alter table public.article_versions enable row level security;
create policy "read shared or own versions" on public.article_versions for select to anon, authenticated
  using (owner_user_id is null or owner_user_id = (select public.my_learner_code()));

-- ---------- self-service export and delete ----------
create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'learner_code', public.my_learner_code(),
    'profile', (select to_jsonb(p) from public.profiles p),
    'level_events', coalesce((select jsonb_agg(e order by e.at) from public.level_events e), '[]'),
    'vault', coalesce((select jsonb_agg(v) from public.vault_words v), '[]'),
    'reads', coalesce((select jsonb_agg(r order by r.started_at) from public.reads r), '[]'),
    'crosswords', coalesce((select jsonb_agg(c) from public.crosswords c), '[]')
  )
$$;
revoke all on function public.export_my_data() from public, anon;
grant execute on function public.export_my_data() to authenticated;

-- Deletes every per-learner row for one learner code. Called by the delete-account
-- Edge Function (service role), which then deletes the auth user (cascading the identity row).
create or replace function private.delete_learner(code uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.word_events where user_id = code;
  delete from public.vault_words where user_id = code;
  delete from public.reads where user_id = code;
  delete from public.daily_feeds where user_id = code;
  delete from public.level_events where user_id = code;
  delete from public.crosswords where user_id = code;
  delete from public.streaks where user_id = code;
  delete from public.article_versions where owner_user_id = code;
  delete from public.profiles where user_id = code;
end $$;
revoke all on function private.delete_learner(uuid) from public, anon, authenticated;

create or replace function public.delete_learner_by_auth(uid uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare code uuid;
begin
  select learner_code into code from private.identities where auth_user_id = uid;
  if code is not null then perform private.delete_learner(code); end if;
  return code;
end $$;
revoke all on function public.delete_learner_by_auth(uuid) from public, anon, authenticated;
grant execute on function public.delete_learner_by_auth(uuid) to service_role;

-- ---------- seed ----------
insert into public.language_packs (id, name, direction, tts_voices)
values ('he', 'Hebrew', 'rtl', '[{"id":"MEuFCMd6dNJqQaLoEa8r","name":"Dalit","key":"dalit"},{"id":"l7Q9rbdCC6j3J5dNlOOg","name":"Itamar","key":"itamar"}]');
