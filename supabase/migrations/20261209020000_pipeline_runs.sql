-- Run log for the nightly pipeline (service role only; no policies = no app access).
create table if not exists public.pipeline_runs (
  id bigint generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  args text,
  status text not null default 'running',
  log text not null default ''
);
alter table public.pipeline_runs enable row level security;
