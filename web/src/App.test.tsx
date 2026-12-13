import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it } from 'vitest'
import './i18n'
import i18n from './i18n'
import App from './App'
import { LocalBackend } from './lib/backend'
import { AppStateProvider } from './state'

function renderApp() {
  return render(
    <MemoryRouter>
      <AppStateProvider api={new LocalBackend(localStorage)}>
        <App />
      </AppStateProvider>
    </MemoryRouter>,
  )
}

describe('first run', () => {
  beforeEach(async () => {
    localStorage.clear()
    await i18n.changeLanguage('en')
  })

  // the longest flow in the suite: CI machines are slower than the 5 s default
  it('goes welcome → demo → onboarding → Today, then deletes all data', { timeout: 20000 }, async () => {
    renderApp()
    fireEvent.click(await screen.findByText('Start learning Hebrew'))
    fireEvent.click(await screen.findByText('English'))
    // nickname, then every screen uses it
    fireEvent.change(await screen.findByLabelText('How should we call you?'), { target: { value: '  Noa  ' } })
    fireEvent.click(screen.getByText('Next'))
    expect(await screen.findByText('Noa, why are you learning Hebrew?')).toBeInTheDocument()
    // why, what's hard, how we help
    fireEvent.click(await screen.findByText('For trips to Israel'))
    fireEvent.click(screen.getByText('Next'))
    fireEvent.click(await screen.findByText("I forget words I learned"))
    fireEvent.click(screen.getByText('Next'))
    expect(await screen.findByText(/come back in tomorrow's articles/)).toBeInTheDocument()
    fireEvent.click(screen.getByText("Let's find your level"))
    // self-assessment
    // self-assessment: one statement per skill; Next stays off until all three are answered
    fireEvent.click(await screen.findByText('I follow simple stories'))
    expect(screen.getByText('Next')).toBeDisabled()
    fireEvent.click(await screen.findByText('I can say simple phrases slowly'))
    fireEvent.click(await screen.findByText("I'm learning to write the letters"))
    fireEvent.click(screen.getByText('Next'))
    // processing moment, then the mini reader: tap a word and save it
    expect(await screen.findByText(/picking your first story/)).toBeInTheDocument()
    expect(await screen.findByText('Try it, Noa: listen, tap, save', {}, { timeout: 3000 })).toBeInTheDocument()
    fireEvent.click(document.querySelector('[data-idx="0"]')!)
    fireEvent.click(await screen.findByText(/Add to my vault/))
    expect(await screen.findByText('Save 2 words you\'d like to learn')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Just right'))
    fireEvent.click(screen.getByText('Next'))
    // result (no accounts in this build, so no save step)
    expect(await screen.findByText(/Your first words/)).toBeInTheDocument()
    fireEvent.click(screen.getByText("Let's go!"))
    expect(await screen.findByText(/of 3 read today/)).toBeInTheDocument()
    expect(screen.getByText(/Good to see you, Noa/)).toBeInTheDocument()
    expect(localStorage.getItem('ivrit.nickname')).toBe('Noa')
    const saved = JSON.parse(localStorage.getItem('ivrit.profile')!)
    expect(saved.level).toBeGreaterThan(2)
    expect(saved.onboarded).toBe(true)
    expect(saved.learningGoal).toBe('travel')
    expect(saved.pains).toEqual(['forget'])
    expect(saved.reminderTime).toBeNull()
    // privacy: the name never goes into the learning profile
    expect(JSON.stringify(saved)).not.toContain('Noa')
    expect(JSON.parse(localStorage.getItem('ivrit.vault')!)).toHaveLength(1)

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(await screen.findByText('Delete all my data'))
    fireEvent.change(screen.getByLabelText(/Type DELETE/), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByText('Delete everything'))
    await waitFor(() => expect(screen.getByText('Start learning Hebrew')).toBeInTheDocument())
    expect(localStorage.getItem('ivrit.profile')).toBeNull()
    expect(localStorage.getItem('ivrit.nickname')).toBeNull()
  })
})

describe('app start', () => {
  beforeEach(async () => {
    cleanup()
    localStorage.clear()
    await i18n.changeLanguage('en')
  })

  it('opens a returning learner straight on Today, even when the session check fails', async () => {
    const api = new LocalBackend(localStorage)
    await api.startDemo()
    const s = (await api.getSession())!
    const profile = { learnerCode: s.learnerCode, uiLang: 'en', packId: 'he', level: 1.5, selfReading: 1, selfSpeaking: 1, selfWriting: 1, nikudPref: 'on', scriptPref: 'print', voicePref: 'dalit', speed: 1, dailyGoal: 3, reminderTime: null, timezone: 'UTC', onboarded: true } as const
    localStorage.setItem('ivrit.sessionCache', JSON.stringify(s))
    localStorage.setItem('ivrit.profileCache', JSON.stringify(profile))
    // network down: the session check throws
    api.getSession = () => Promise.reject(new Error('offline'))
    render(
      <MemoryRouter>
        <AppStateProvider api={api}>
          <App />
        </AppStateProvider>
      </MemoryRouter>,
    )
    // no splash, no welcome or onboarding on the way
    expect(screen.queryByTestId('splash')).toBeNull()
    expect(screen.queryByText('Start learning Hebrew')).toBeNull()
    expect(await screen.findByText(/read today/)).toBeInTheDocument()
    await new Promise((r) => setTimeout(r, 1500)) // the failed check (with retries) must not sign the learner out
    expect(screen.queryByText('Start learning Hebrew')).toBeNull()
    expect(screen.getByText(/read today/)).toBeInTheDocument()
  })
})
