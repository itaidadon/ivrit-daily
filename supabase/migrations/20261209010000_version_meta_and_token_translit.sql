alter table public.article_versions add column if not exists meta jsonb not null default '{}';
alter table public.tokens add column if not exists translit text;
