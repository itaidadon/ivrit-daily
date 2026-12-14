/// <reference types="node" />
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { alephClipTexts } from './alephAudio'

// The pipeline voices the texts listed in pipeline/aleph_texts.json. After changing a lesson, refresh it with:
//   WRITE_ALEPH_TEXTS=1 npx vitest run src/content/alephAudio.test.ts
const FILE = resolve(__dirname, '../../../pipeline/aleph_texts.json')

describe('Aleph audio list', () => {
  it('matches the lesson content, so every syllable, word and phrase gets voiced', () => {
    const texts = alephClipTexts()
    if (process.env.WRITE_ALEPH_TEXTS) writeFileSync(FILE, JSON.stringify(texts, null, 1) + '\n')
    expect(existsSync(FILE)).toBe(true)
    expect(JSON.parse(readFileSync(FILE, 'utf8'))).toEqual(texts)
  })

  it('lists each text once', () => {
    const texts = alephClipTexts()
    expect(new Set(texts).size).toBe(texts.length)
  })
})
