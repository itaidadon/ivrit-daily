import { describe, expect, it } from 'vitest'
import { CORE_UNITS } from '../content/aleph'
import { fullSpelling, isKnown, knownTokens, plain, pointLine, roleplayFor, roleplayLexicon, translitText, unitVaultWords, letterVaultWords, unknownIn } from './core'
import { markRoleplay, roleplaysDone } from './talk'
import { planUnit } from './lessonPlan'

const units = CORE_UNITS.map((u) => u.core!)

describe('survival core content', () => {
  it('has 15 units of about 20 words, about 300 in all', () => {
    expect(units).toHaveLength(15)
    for (const c of units) expect(c.words.length).toBeGreaterThanOrEqual(15)
    const total = units.reduce((n, c) => n + c.words.length, 0)
    expect(total).toBeGreaterThanOrEqual(280)
    expect(total).toBeLessThanOrEqual(320)
  })

  it('teaches each word once', () => {
    const seen = new Map<string, string>()
    CORE_UNITS.forEach((u) =>
      u.core!.words.forEach((w) => {
        expect(seen.get(w.he), `${w.he} is in ${seen.get(w.he)} and ${u.id}`).toBeUndefined()
        seen.set(w.he, u.id)
      }),
    )
  })

  it('writes every word, form and scene line with nikud', () => {
    for (const c of units) {
      for (const w of c.words) for (const x of [w.he, ...(w.forms ?? [])]) expect(x, x).toMatch(/[ְ-ּ]/)
      for (const l of c.scene.lines) for (const t of l.he.split(/\s+/)) if (plain(t).length > 1) expect(t, l.he).toMatch(/[ְ-ּ]/)
    }
  })

  it('scenes use only words taught in that unit or before (letters lessons, earlier units, names)', () => {
    units.forEach((c, n) => {
      const known = knownTokens(units, n)
      for (const l of c.scene.lines) expect(unknownIn(l.he, known), `U${n + 1}: ${l.he}`).toEqual([])
    })
  })

  it('scenes are 4 to 9 lines between the two speakers', () => {
    for (const c of units) {
      expect(c.scene.lines.length).toBeGreaterThanOrEqual(4)
      expect(c.scene.lines.length).toBeLessThanOrEqual(9)
      expect(new Set(c.scene.lines.map((l) => l.who)).size).toBe(2)
    }
  })

  it('a later word is not known before its unit', () => {
    const known = knownTokens(units, 0)
    expect(isKnown(plain('רוֹפֵא'), known)).toBe(false)
    expect(isKnown(plain('וְאַתָּה'), known)).toBe(true)
  })
})

describe('full spelling for the crossword', () => {
  it('adds vav for kubutz and holam, yod before a doubled letter', () => {
    expect(fullSpelling('סֻכָּר')).toBe('סוכר')
    expect(fullSpelling('חֹרֶף')).toBe('חורף')
    expect(fullSpelling('מִטָּה')).toBe('מיטה')
    expect(fullSpelling('רֹאשׁ')).toBe('ראש')
    expect(fullSpelling('אֵיפֹה')).toBe('איפה')
    expect(fullSpelling('מִשְׁפָּחָה')).toBe('משפחה')
  })
})

describe('a finished unit', () => {
  it('adds its words to the vault as New, with the scene line as context', () => {
    const u = CORE_UNITS[0]
    const words = unitVaultWords(u, 'en', '2026-12-15')
    expect(words).toHaveLength(u.core!.words.length)
    expect(words.every((w) => w.status === 'new' && w.dueOn === '2026-12-16' && w.articleId === 'aleph-U1')).toBe(true)
    const ani = words.find((w) => w.lemma === 'אֲנִי')!
    expect(ani.answer).toBe('אני')
    expect(ani.clue).toBe('I')
    expect(ani.sentence).toContain('אֲנִי')
    // Phrases stay out of the crossword.
    expect(words.find((w) => w.lemma === 'בֹּקֶר טוֹב')!.answer).toBeUndefined()
  })

  it('plays every word, a practice round per five words, the scene and a celebration', () => {
    for (const u of CORE_UNITS) {
      const steps = planUnit(u)
      expect(steps.filter((s) => s.kind === 'word')).toHaveLength(u.core!.words.length)
      expect(steps.filter((s) => s.kind === 'scene')).toHaveLength(1)
      expect(steps.at(-1)!.kind).toBe('done')
      for (const s of steps) if (s.kind === 'match') expect(s.options.map((o) => o.en)).toContain(s.meaning.en)
      for (const s of steps) if (s.kind === 'pick') expect(s.options).toContain(s.answer)
    }
  })
})

describe('transliteration of core words and scene lines', () => {
  it('uses the taught stress hints, also after a prefix, and keeps homographs apart', () => {
    expect(translitText('זֹאת אִמָּא שֶׁלִּי', 'en')).toBe('zot I-ma she-LI')
    expect(translitText('וְכַמָּה', 'en')).toBe('ve-KHA-ma')
    expect(translitText('כַּמָּה פְּעָמִים בְּיוֹם?', 'en')).toBe('KA-ma pe-a-MIM be-YOM')
    expect(translitText('מַיִם', 'en')).toBe('MA-yim')
  })
  it('reads final-he verbs, נָעִים and the article right', () => {
    expect(translitText('רוֹצֶה', 'en')).toBe('ro-TSE')
    expect(translitText('נָעִים', 'en')).toBe('na-IM')
    expect(translitText('הָרְחוֹב', 'en')).toBe('ha-re-KHOV')
    expect(translitText('הַתְּעוּפָה', 'en')).toBe('ha-te-u-FA')
    expect(translitText('וְיוֹרֵד', 'en')).toBe('ve-yo-RED')
  })
})

describe('end of unit: Say it back and the role-play', () => {
  it('asks to say three short scene lines before the celebration', () => {
    for (const u of CORE_UNITS) {
      const steps = planUnit(u)
      const say = steps.find((s) => s.kind === 'say')
      expect(say, u.id).toBeTruthy()
      if (say?.kind !== 'say') continue
      expect(say.lines.length).toBeLessThanOrEqual(3)
      for (const i of say.lines) expect(u.core!.scene.lines[i].he.split(/\s+/).length).toBeLessThanOrEqual(8)
      expect(steps.at(-2)!.kind).toBe('say')
    }
  })

  it('gives the tutor the scene, both roles and only the words taught so far', () => {
    const rp = roleplayFor(CORE_UNITS[3], 'a')!
    expect(rp.learner_role).toBe('Maayane')
    expect(rp.tutor_role).toBe('Yoni')
    expect(rp.tutor_gender).toBe('a man')
    expect(rp.scene).toContain('Yoni: שלום, מה את רוצה?')
    expect(rp.words).toContain('קפה')
    expect(rp.words).toContain('שלום')
    expect(rp.words).not.toContain('רופא') // unit 15
    expect(roleplayFor(CORE_UNITS[0], 'b')!.learner_gender).toBe('a man')
  })

  it('remembers which units were role-played (free, once per unit)', () => {
    const store = new Map<string, string>()
    const s = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) } as unknown as Storage
    expect(roleplaysDone(s)).toEqual([])
    markRoleplay('U2', s)
    markRoleplay('U2', s)
    expect(roleplaysDone(s)).toEqual(['U2'])
  })
})

describe('role-play pointing', () => {
  const lex = roleplayLexicon(0)
  it('gives the tutor\'s unpointed words their nikud back, keeping punctuation', () => {
    const out = pointLine('בוקר טוב, יוני! מה נשמע?', lex)
    expect(out.map((t) => t.he!.normalize())).toEqual(['בֹּקֶר', 'טוֹב,', 'יוֹנִי!', 'מָה', 'נִשְׁמָע?'].map((x) => x.normalize()))
    expect(translitText(out.map((t) => t.he).join(' '), 'en')).toBe('BO-ker tov yo-NI ma nish-MA')
  })
  it('handles full spelling overrides and a glued "and"', () => {
    expect(pointLine('אמא', roleplayLexicon(1))[0].he).toBe('אִמָּא')
    expect(pointLine('ותודה', lex)[0].he).toBe('וְתוֹדָה')
  })
  it('adds glued prefixes with their vowels', () => {
    const lex9 = roleplayLexicon(9)
    expect(pointLine('בשבת', lex9)[0].he!.normalize()).toBe('בְּשַׁבָּת'.normalize())
    expect(pointLine('והעוגה', lex9)[0].he!.normalize()).toBe('וְהָעוּגָה'.normalize())
  })
  it('picks the form for the speaker or the listener', () => {
    const lex9 = roleplayLexicon(9)
    expect(pointLine('אני רוצה', lex9, { speaker: 'f', listener: 'm' })[1].he).toBe('רוֹצָה')
    expect(pointLine('אתה רוצה', lex9, { speaker: 'f', listener: 'm' })[1].he).toBe('רוֹצֶה')
  })
  it('leaves a word it was never taught unpointed', () => {
    expect(pointLine('מחשב', lex)[0].he).toBeUndefined()
  })
  it('sends the tutor the crossword spelling of overridden words', () => {
    expect(roleplayFor(CORE_UNITS[1], 'a')!.words).toContain('אמא')
  })
})

describe('letter lesson vault words', () => {
  it('adds the words a letter lesson reads, and its extra words only when done', async () => {
    const { LETTER_LESSONS } = await import('../content/aleph')
    const l1 = LETTER_LESSONS[0]
    const words = letterVaultWords(l1, 'en', '2026-12-16')
    expect(words.map((w) => w.lemma)).toEqual(['לוֹ', 'שָׁם', 'מָה', 'שָׁלוֹם'])
    expect(words.find((w) => w.lemma === 'שָׁלוֹם')).toMatchObject({ translation: 'hello, peace', translit: 'sha-LOM', answer: 'שלום', articleId: 'aleph-L1' })
    expect(letterVaultWords(l1, 'en', '2026-12-16', true).map((w) => w.lemma)).toContain('שָׁלוֹשׁ')
    expect(letterVaultWords(CORE_UNITS[0], 'en', '2026-12-16')).toEqual([])
  })
})
