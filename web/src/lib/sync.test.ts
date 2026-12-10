import { describe, expect, it, vi } from 'vitest'
import type { SupabaseClient } from '@supabase/supabase-js'
import { LocalBackend, SupabaseBackend, type SyncItem } from './backend'
import { newWord, type VaultWord } from './vault'

const word = (lemma: string): VaultWord =>
  newWord({ lemma, surface: lemma, translit: '', pos: 'noun', translation: 't', sentence: '', articleId: 'a', tokenIdx: 0 }, '2026-12-10')

describe('local-first learner data', () => {
  it('reports every change and merges remote items (newer wins, tombstones, reads, level events)', async () => {
    localStorage.clear()
    const b = new LocalBackend(localStorage)
    const seen: SyncItem[] = []
    b.onChange = (i) => seen.push(i)
    await b.putVaultWord(word('בַּיִת'))
    await b.markRead('v-1', '2026-12-10')
    await b.addLevelEvent({ date: '2026-12-10', articleId: 'v-1', source: 'feedback', delta: 0.5, level: 2.5 })
    expect(seen.map((s) => s.kind)).toEqual(['vault', 'read', 'level'])

    const local = (await b.listVault())[0]
    const older = { kind: 'vault', key: 'בַּיִת', data: { ...local, translation: 'old' }, updated_at: '2000-01-01T00:00:00Z' } as SyncItem
    expect(b.applyRemote([older])).toBe(false)
    const newer = { kind: 'vault', key: 'סֵפֶר', data: word('סֵפֶר'), updated_at: '2099-01-01T00:00:00Z' } as SyncItem
    const gone = { kind: 'vault', key: 'בַּיִת', data: {}, deleted: true, updated_at: '2099-01-01T00:00:00Z' } as SyncItem
    const read = { kind: 'read', key: '2026-12-09|v-2', data: { date: '2026-12-09', articleId: 'v-2' }, updated_at: '2099-01-01T00:00:00Z' } as SyncItem
    const lvl = seen[2]
    expect(b.applyRemote([newer, gone, read, lvl])).toBe(true)
    expect((await b.listVault()).map((w) => w.lemma)).toEqual(['סֵפֶר'])
    expect(await b.readDates()).toEqual(['2026-12-09', '2026-12-10'])
    expect(await b.levelEvents()).toHaveLength(1) // same event not duplicated
  })

  it('pushes the outbox, pulls other devices, and keeps queued changes while offline', async () => {
    localStorage.clear()
    const pushed: SyncItem[][] = []
    let rpcFails = false
    const remote = [{ kind: 'vault', key: 'עִיר', data: word('עִיר'), deleted: false, updated_at: '2099-01-01T00:00:00Z', synced_at: '2026-12-10T10:00:00Z' }]
    const query = { select: () => query, gt: () => query, order: () => query, limit: () => Promise.resolve({ data: remote, error: null }) }
    const sb = {
      auth: { getSession: async () => ({ data: { session: { user: {} } } }), onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }) },
      rpc: vi.fn(async (fn: string, args: { items: SyncItem[] }) => {
        if (fn === 'my_learner_code') return { data: '11111111-1111-4111-8111-111111111111', error: null }
        if (rpcFails) return { data: null, error: { message: 'offline' } }
        pushed.push(args.items)
        return { data: null, error: null }
      }),
      from: () => query,
    } as unknown as SupabaseClient
    const b = new SupabaseBackend(sb)
    await b.putVaultWord(word('בַּיִת'))
    rpcFails = true
    await b.sync()
    expect(JSON.parse(localStorage.getItem('ivrit.sync.outbox')!)).toHaveProperty(['vault:בַּיִת'])
    rpcFails = false
    await b.sync()
    expect(pushed.flat().map((i) => i.key)).toContain('בַּיִת')
    expect(localStorage.getItem('ivrit.sync.outbox')).toBe('{}')
    expect((await b.listVault()).map((w) => w.lemma).sort()).toEqual(['בַּיִת', 'עִיר'].sort())
    expect(localStorage.getItem('ivrit.sync.lastPull')).toBe('2026-12-10T10:00:00Z')
  })
})
