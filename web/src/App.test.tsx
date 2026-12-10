import { fireEvent, render, screen, waitFor } from '@testing-library/react'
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

  it('goes welcome → demo → onboarding → Today, then deletes all data', async () => {
    renderApp()
    fireEvent.click(await screen.findByText('Start learning Hebrew'))
    fireEvent.click(await screen.findByText('English'))
    // why, what's hard, how we help
    fireEvent.click(await screen.findByText('For trips to Israel'))
    fireEvent.click(screen.getByText('Next'))
    fireEvent.click(await screen.findByText("I forget words I learned"))
    fireEvent.click(screen.getByText('Next'))
    expect(await screen.findByText(/come back in tomorrow's articles/)).toBeInTheDocument()
    fireEvent.click(screen.getByText("Let's find your level"))
    // self-assessment
    fireEvent.change(await screen.findByLabelText('Reading'), { target: { value: '4' } })
    fireEvent.click(screen.getByText('Next'))
    // processing moment, then the mini reader: tap a word and save it
    expect(await screen.findByText(/Picking your first story/)).toBeInTheDocument()
    expect(await screen.findByText('Try it: listen, tap, save', {}, { timeout: 3000 })).toBeInTheDocument()
    fireEvent.click(document.querySelector('[data-idx="0"]')!)
    fireEvent.click(await screen.findByText(/Add to my vault/))
    expect(await screen.findByText('Save 2 words you\'d like to learn')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Just right'))
    fireEvent.click(screen.getByText('Next'))
    // result (no accounts in this build, so no save step)
    expect(await screen.findByText(/Your first words/)).toBeInTheDocument()
    fireEvent.click(screen.getByText("Let's go!"))
    expect(await screen.findByText(/of 3 read today/)).toBeInTheDocument()
    const saved = JSON.parse(localStorage.getItem('ivrit.profile')!)
    expect(saved.level).toBeGreaterThan(2)
    expect(saved.onboarded).toBe(true)
    expect(saved.learningGoal).toBe('travel')
    expect(saved.pains).toEqual(['forget'])
    expect(saved.reminderTime).toBeNull()
    expect(JSON.parse(localStorage.getItem('ivrit.vault')!)).toHaveLength(1)

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(await screen.findByText('Delete all my data'))
    fireEvent.change(screen.getByLabelText(/Type DELETE/), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByText('Delete everything'))
    await waitFor(() => expect(screen.getByText('Start learning Hebrew')).toBeInTheDocument())
    expect(localStorage.getItem('ivrit.profile')).toBeNull()
  })
})
