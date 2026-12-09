-- Anonymous (demo) visitors can't run my_learner_code(); give them shared versions only.
drop policy if exists "read shared or own versions" on public.article_versions;
create policy "read shared versions" on public.article_versions for select to anon using (owner_user_id is null);
create policy "read shared or own versions" on public.article_versions for select to authenticated
  using (owner_user_id is null or owner_user_id = (select public.my_learner_code()));
