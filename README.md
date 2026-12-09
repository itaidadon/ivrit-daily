# Ivrit Daily

Learn modern Hebrew from today's Israel: five short articles a day at your level, karaoke audio, tap-to-translate, a word vault and a daily crossword.

The product spec and architecture doc is the source of truth: https://claude.ai/artifact/UUDcGReoo41ZgT2a14LsVh

## Layout

- `web/` React + TypeScript + Vite PWA (Tailwind v4, Framer Motion, i18next EN/FR/ES)
- `supabase/migrations/` Postgres schema with row-level security; learning data is keyed by a random learner code
- `supabase/functions/` Edge Functions (`delete-account`)

## Develop

```bash
cd web
npm install
npm run dev        # demo mode if VITE_SUPABASE_* are empty
npm test           # short unit tests (keep the suite under a few seconds)
npm run build
```

## Testing policy

Each build runs only short, focused unit tests (10 minutes at most). Full-app QA runs only at large milestones.

## Milestones

1. Foundation: app shell, welcome animation, sign-in, onboarding, schema, profile, delete/export data
2. Reader: Today cards, nikud/script toggles, karaoke player, tap-to-translate, vault
3. Daily content pipeline: news ingest, leveled articles, nikud, ElevenLabs audio with word timings
4. Learning loop: feedback card and level model, crossword, profile progress, settings

## Nightly pipeline (`pipeline/`)

Python job run by `.github/workflows/nightly.yml` (03:00 Israel time, or manually with options): RSS headlines → Claude Sonnet 5.5 story pick and neutral fact sheets → leveled versions (only the levels learners use, ±0.5) → Dicta nikud (`dicta-il/dictabert-large-char-menaked`, CC BY 4.0) → Claude Haiku 5.5 glosses (EN/FR/ES, ambiguous-word flags) → ElevenLabs v3 audio with word timings (plain text, nikud only on ambiguous words) → Supabase.
Missing voices are generated on first open by the `voice` Edge Function and cached.

Repo secrets needed: `ANTHROPIC_API_KEY`, `ELEVENLABS_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`.

```bash
cd pipeline && pip install -r requirements.txt pytest && python -m pytest -q tests
```
