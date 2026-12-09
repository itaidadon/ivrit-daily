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
