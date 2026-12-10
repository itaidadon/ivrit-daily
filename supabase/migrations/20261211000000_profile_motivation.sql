-- Onboarding answers (2026-12-11): why the learner studies Hebrew and what has been hard.
-- Keyed to the learner code like the rest of the profile; no identity data.
alter table public.profiles add column if not exists learning_goal text;
alter table public.profiles add column if not exists pains text[] not null default '{}';
