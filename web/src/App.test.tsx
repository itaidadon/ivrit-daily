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
    fireEvent.click(await screen.findByText('Try it without an account'))
    // step 1: self-assessment
    fireEvent.change(await screen.findByLabelText('Reading'), { target: { value: '4' } })
    fireEvent.click(screen.getByText('Next'))
    // step 2: calibration read
    fireEvent.click(await screen.findByText('Just right'))
    fireEvent.click(screen.getByText('Next'))
    // step 3: goal and voice
    fireEvent.click(await screen.findByText("Let's go!"))
    expect(await screen.findByText(/of 3 read today/)).toBeInTheDocument()
    const saved = JSON.parse(localStorage.getItem('ivrit.profile')!)
    expect(saved.level).toBeGreaterThan(2)
    expect(saved.onboarded).toBe(true)

    fireEvent.click(screen.getByText('Profile'))
    fireEvent.click(await screen.findByText('Delete all my data'))
    fireEvent.change(screen.getByLabelText(/Type DELETE/), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByText('Delete everything'))
    await waitFor(() => expect(screen.getByText('Start learning Hebrew')).toBeInTheDocument())
    expect(localStorage.getItem('ivrit.profile')).toBeNull()
  })
})
