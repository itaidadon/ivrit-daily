import { fireEvent, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import i18n from '../i18n'
import { defaultProfile, LocalBackend } from '../lib/backend'
import { AppStateProvider } from '../state'
import App from '../App'

async function setup() {
  localStorage.clear()
  await i18n.changeLanguage('en')
  const api = new LocalBackend(localStorage)
  const s = await api.startDemo()
  await api.saveProfile({ ...defaultProfile(s.learnerCode, 'en'), level: 2.5, onboarded: true })
  render(
    <MemoryRouter initialEntries={['/read/seed-level2']}>
      <AppStateProvider api={api}>
        <App />
      </AppStateProvider>
    </MemoryRouter>,
  )
  return api
}

describe('reader', () => {
  beforeEach(() => {
    HTMLMediaElement.prototype.pause = () => {}
  })

  it('shows nikud by default below level 7 and strips it on toggle', async () => {
    await setup()
    expect(await screen.findAllByText('פָּלָאפֶל')).not.toHaveLength(0)
    fireEvent.click(screen.getByRole('button', { name: 'Nikud' }))
    expect(screen.queryAllByText('פָּלָאפֶל')).toHaveLength(0)
    expect(screen.getAllByText('פלאפל').length).toBeGreaterThan(0)
  })

  it('taps a word, shows its translation and saves it to the vault', async () => {
    const api = await setup()
    const word = (await screen.findAllByText('רְחוֹב'))[0]
    fireEvent.click(word)
    const sheet = await screen.findByRole('dialog', { name: 'Word details' })
    expect(within(sheet).getByText('street')).toBeInTheDocument()
    fireEvent.click(within(sheet).getByText(/Add to my vault/))
    expect(await within(sheet).findByText(/In your vault/)).toBeInTheDocument()
    const vault = await api.listVault()
    expect(vault).toHaveLength(1)
    expect(vault[0]).toMatchObject({ lemma: 'רְחוֹב', translation: 'street', status: 'new' })
    expect(vault[0].sentence).toContain('רְחוֹב.')
  })

  it('finishes with a feedback card that moves the level and logs the event', async () => {
    const api = await setup()
    fireEvent.click((await screen.findAllByRole('button', { name: 'I finished reading' }))[0])
    expect(await screen.findByText('How did that feel?')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Too easy' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Your level: 2.8')
    expect((await api.loadProfile())?.level).toBe(2.75)
    const ev = await api.levelEvents()
    expect(ev).toMatchObject([{ source: 'feedback', delta: 0.25, articleId: 'seed-level2' }])
    expect(await api.readsOn(new Date().toISOString().slice(0, 10))).toContain('seed-level2')
    expect((await api.listVault()).length).toBeGreaterThan(0) // key words auto-added
  })
})
