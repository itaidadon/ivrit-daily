// Loads today's articles: from Postgres when the nightly pipeline has published, else the seed preview.
import type { SupabaseClient } from '@supabase/supabase-js'
import { SEED_ARTICLES } from '../content/seed'
import { SEED_HEADWORDS } from '../content/seedHeadwords'
import type { Article, Category, Gloss, Headword, Timing } from './articles'
import { repairLemma } from './hebrew'
import { versionLevel } from './level'

const cache = new Map<string, Article>()
SEED_ARTICLES.forEach((a) => {
  // sample articles get dictionary-form crossword answers and clues too
  a.headwords ??= a.glossary.map((g) => {
    const h = g && SEED_HEADWORDS[g[0]]
    return h ? { plain: h[0], clue: { en: h[1], fr: h[2], es: h[3] } } : null
  })
  cache.set(a.id, a)
})

export function cachedArticle(id: string) {
  return cache.get(id)
}

interface VersionRow {
  id: number
  level: number
  title_nikud: string | null
  title: string
  body_nikud: string
  sources: { name: string; url: string }[]
  audio: Record<string, { url: string; timings: Timing[] }>
  meta: { translations?: Record<'en' | 'fr' | 'es', string> }
}
interface StoryRow {
  id: number
  category: Category
  slot: number
  status: 'ready' | 'extra'
  article_versions: VersionRow[]
}

/** Pick the shared version for a learner: their half level, else the closest below, else the closest above. */
export function pickVersion<T extends { level: number }>(versions: T[], level: number): T | undefined {
  const target = versionLevel(level)
  const sorted = [...versions].sort((a, b) => Number(a.level) - Number(b.level))
  const below = sorted.filter((v) => Number(v.level) <= target)
  return below[below.length - 1] ?? sorted[0]
}

const ORDER: Category[] = ['news', 'culture', 'cuisine']

export function toArticle(story: Pick<StoryRow, 'category'>, v: VersionRow, glossary: (Gloss | null)[] = []): Article {
  const words = (v.body_nikud.match(/\S+/g) ?? []).length
  return {
    id: `v-${v.id}`,
    category: story.category,
    level: Number(v.level),
    minutes: Math.max(1, Math.round(words / 60)),
    title: v.title_nikud ?? v.title,
    body: v.body_nikud,
    titleTranslation: v.meta?.translations ?? { en: '', fr: '', es: '' },
    glossary,
    audio: v.audio as Article['audio'],
    sources: v.sources ?? [],
  }
}

export async function loadToday(sb: SupabaseClient | null, date: string, level: number, extras = false): Promise<Article[]> {
  return (await loadTodayResult(sb, date, level, extras)).articles
}

/**
 * Today's articles. `failed` = the request errored (network, auth still starting): callers should retry
 * rather than show the samples, which are only for days with no articles at all.
 */
export async function loadTodayResult(sb: SupabaseClient | null, date: string, level: number, extras = false): Promise<{ articles: Article[]; failed: boolean }> {
  if (!sb) return { articles: SEED_ARTICLES, failed: false }
  const statuses = extras ? ['ready', 'extra'] : ['ready']
  const query = (d: string) =>
    sb
      .from('stories')
      .select('id, category, slot, status, article_versions(id, level, title, title_nikud, body_nikud, sources, audio, meta)')
      .eq('pack_id', 'he')
      .eq('date', d)
      .in('status', statuses)
  let { data, error } = await query(date)
  if (error) return { articles: SEED_ARTICLES, failed: true }
  // The learner's day can start before tonight's edition is out (e.g. just after midnight in Israel): show the latest one.
  if (!data?.length) {
    const latest = await sb.from('stories').select('date').eq('pack_id', 'he').lte('date', date).eq('status', 'ready').order('date', { ascending: false }).limit(1)
    if (latest.error) return { articles: SEED_ARTICLES, failed: true }
    const d = (latest.data?.[0] as { date?: string } | undefined)?.date
    if (d) ({ data, error } = await query(d))
    if (error) return { articles: SEED_ARTICLES, failed: true }
  }
  if (!data?.length) return { articles: SEED_ARTICLES, failed: false }
  const stories = (data as unknown as StoryRow[]).sort((a, b) => ORDER.indexOf(a.category) - ORDER.indexOf(b.category) || a.slot - b.slot)
  const out: Article[] = []
  for (const s of stories) {
    const v = pickVersion(s.article_versions, level)
    if (!v) continue
    const a = toArticle(s, v)
    if (!cache.get(a.id)?.glossary.length) cache.set(a.id, a)
    out.push(cache.get(a.id)!)
  }
  return { articles: out.length ? out : SEED_ARTICLES, failed: false }
}

interface TokenRow {
  idx: number
  translit: string | null
  pos: string | null
  surface_nikud?: string | null
  lemmas: { lemma_nikud: string; lemma_plain?: string; lemma_translations?: { ui_lang: 'en' | 'fr' | 'es'; gloss: string }[] } | null
}
interface GlossRow {
  idx: number
  ui_lang: 'en' | 'fr' | 'es'
  gloss: string
}

export function buildGlossary(tokens: TokenRow[], glosses: GlossRow[]): (Gloss | null)[] {
  const n = Math.max(0, ...tokens.map((t) => t.idx + 1))
  const g: (Gloss | null)[] = Array.from({ length: n }, () => null)
  const by = new Map<string, string>(glosses.map((x) => [`${x.idx}:${x.ui_lang}`, x.gloss]))
  for (const t of tokens) {
    g[t.idx] = [repairLemma(t.lemmas?.lemma_nikud ?? '', t.surface_nikud ?? ''), t.translit ?? '', t.pos ?? '', by.get(`${t.idx}:en`) ?? '', by.get(`${t.idx}:fr`) ?? '', by.get(`${t.idx}:es`) ?? '']
  }
  return g
}

export function buildHeadwords(tokens: TokenRow[]): (Headword | null)[] {
  const n = Math.max(0, ...tokens.map((t) => t.idx + 1))
  const h: (Headword | null)[] = Array.from({ length: n }, () => null)
  for (const t of tokens) {
    const l = t.lemmas
    if (!l?.lemma_plain) continue
    h[t.idx] = { plain: l.lemma_plain, clue: Object.fromEntries((l.lemma_translations ?? []).map((x) => [x.ui_lang, x.gloss])) }
  }
  return h
}

/** Current dictionary-form headword clues, looked up by lemma. */
export async function headwordsFor(sb: SupabaseClient | null, lemmas: string[]): Promise<Map<string, Headword>> {
  const out = new Map<string, Headword>()
  if (!sb || !lemmas.length) return out
  const chunks = Array.from({ length: Math.ceil(lemmas.length / 60) }, (_, i) => lemmas.slice(i * 60, i * 60 + 60))
  const res = await Promise.all(chunks.map((c) => sb.from('lemmas').select('lemma_nikud, lemma_plain, lemma_translations(ui_lang, gloss)').in('lemma_nikud', c)))
  for (const l of res.flatMap((r) => r.data ?? []) as NonNullable<TokenRow['lemmas']>[]) {
    if (!out.has(l.lemma_nikud)) out.set(l.lemma_nikud, { plain: l.lemma_plain ?? '', clue: Object.fromEntries((l.lemma_translations ?? []).map((x) => [x.ui_lang, x.gloss])) })
  }
  return out
}

/** Loads an article's text and glossary into the cache (never generates audio), so opening it is instant. */
export function prefetchArticle(sb: SupabaseClient | null, id: string) {
  return loadArticle(sb, id, null).catch(() => undefined)
}

/** Full article with glossary (and audio for the voice, generated on first use if missing; voice null = text only). */
export async function loadArticle(sb: SupabaseClient | null, id: string, voice: 'dalit' | 'itamar' | null): Promise<Article | undefined> {
  const a = cache.get(id)
  if (!sb || !id.startsWith('v-')) return a
  const vid = Number(id.slice(2))
  let art = a
  if (!art || !art.glossary.length) {
    const [{ data: v }, { data: toks }, { data: gl }] = await Promise.all([
      sb.from('article_versions').select('id, level, title, title_nikud, body_nikud, sources, audio, meta, stories(category)').eq('id', vid).maybeSingle(),
      sb.from('tokens').select('idx, translit, pos, surface_nikud, lemmas(lemma_nikud, lemma_plain, lemma_translations(ui_lang, gloss))').eq('version_id', vid).order('idx'),
      sb.from('token_glosses').select('idx, ui_lang, gloss').eq('version_id', vid),
    ])
    if (!v) return undefined
    const story = (v as unknown as { stories: { category: Category } }).stories
    art = toArticle(story, v as unknown as VersionRow, buildGlossary((toks ?? []) as unknown as TokenRow[], (gl ?? []) as GlossRow[]))
    art.headwords = buildHeadwords((toks ?? []) as unknown as TokenRow[])
    cache.set(id, art)
  }
  if (voice && !art.audio?.[voice]) {
    const { data } = await sb.functions.invoke('voice', { body: { version_id: vid, voice } })
    if (data?.url) {
      art = { ...art, audio: { ...art.audio, [voice]: data } }
      cache.set(id, art)
    }
  }
  return art
}
