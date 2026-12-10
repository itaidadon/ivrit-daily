-- Local-first learner data (Itai, 2026-12-10): the device keeps the vault, reads and level history
-- so the app works offline, and syncs them here. One row per item, last write wins on updated_at.
--   kind 'vault' : key = lemma (with nikud), data = VaultWord
--   kind 'read'  : key = '<date>|<articleId>', data = {date, articleId}
--   kind 'level' : key = '<date>|<articleId>|<source>|<n>', data = LevelEvent
create table if not exists public.learner_items (
  user_id uuid not null,
  kind text not null check (kind in ('vault', 'read', 'level')),
  key text not null,
  data jsonb not null,
  deleted boolean not null default false,
  updated_at timestamptz not null,
  synced_at timestamptz not null default now(),
  primary key (user_id, kind, key)
);
create index if not exists learner_items_pull on public.learner_items (user_id, synced_at);

alter table public.learner_items enable row level security;
create policy "own rows" on public.learner_items for all to authenticated
  using (user_id = (select public.my_learner_code()))
  with check (user_id = (select public.my_learner_code()));

-- Server stamps synced_at so devices can pull "everything since my last pull" without trusting device clocks.
create or replace function public.learner_items_stamp()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.synced_at := now();
  return new;
end $$;
create trigger learner_items_stamp before insert or update on public.learner_items
  for each row execute function public.learner_items_stamp();

-- Upsert that keeps the newer copy when two devices edit the same item.
create or replace function public.sync_learner_items(items jsonb)
returns void language sql security invoker set search_path = '' as $$
  insert into public.learner_items (user_id, kind, key, data, deleted, updated_at)
  select public.my_learner_code(), i->>'kind', i->>'key', i->'data', coalesce((i->>'deleted')::boolean, false), (i->>'updated_at')::timestamptz
  from jsonb_array_elements(items) i
  on conflict (user_id, kind, key) do update
    set data = excluded.data, deleted = excluded.deleted, updated_at = excluded.updated_at
    where public.learner_items.updated_at < excluded.updated_at
$$;
revoke all on function public.sync_learner_items(jsonb) from public, anon;
grant execute on function public.sync_learner_items(jsonb) to authenticated;

create or replace function public.export_my_data()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'learner_code', public.my_learner_code(),
    'profile', (select to_jsonb(p) from public.profiles p),
    'level_events', coalesce((select jsonb_agg(e order by e.at) from public.level_events e), '[]'),
    'vault', coalesce((select jsonb_agg(v) from public.vault_words v), '[]'),
    'reads', coalesce((select jsonb_agg(r order by r.started_at) from public.reads r), '[]'),
    'crosswords', coalesce((select jsonb_agg(c) from public.crosswords c), '[]'),
    'learner_items', coalesce((select jsonb_agg(jsonb_build_object('kind', l.kind, 'key', l.key, 'data', l.data, 'deleted', l.deleted, 'updated_at', l.updated_at)) from public.learner_items l), '[]')
  )
$$;

create or replace function private.delete_learner(code uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  delete from public.learner_items where user_id = code;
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
