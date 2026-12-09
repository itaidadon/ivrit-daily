import { describe, expect, it } from 'vitest'
import en from './en.json'
import es from './es.json'
import fr from './fr.json'

const keys = (o: object, p = ''): string[] =>
  Object.entries(o).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) ? keys(v, `${p}${k}.`) : [`${p}${k}`]))

describe('translations', () => {
  it('FR and ES have exactly the EN keys', () => {
    expect(keys(fr).sort()).toEqual(keys(en).sort())
    expect(keys(es).sort()).toEqual(keys(en).sort())
  })
})
