-- Aleph starter track (2026-12-14): progress syncs as one more learner item.
--   kind 'track' : key = 'aleph', data = TrackState (done lessons, skipLetters, graduatedAt)
alter table public.learner_items drop constraint if exists learner_items_kind_check;
alter table public.learner_items add constraint learner_items_kind_check check (kind in ('vault', 'read', 'level', 'track'));
